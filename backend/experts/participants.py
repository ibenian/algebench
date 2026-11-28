"""Invited participants: other voices in a presentation, each with a pedagogical role.

A presentation (a scene walk-through, a Type along turn) is one expert call that returns one playback object. When
the learner invites participants, the same call writes their lines too: each spoken step names its ``speaker`` (empty
for the primary presenter), and the client plays it in that participant's character, voice and delivery mode. One
call keeps the conversation coherent (the presenter answers the question it was just asked, on the same view) and
in sync with the code, the math and the drawing the beats act on.

A **role** is why and how a participant contributes (the Skeptic brings counterexamples); its **style** is the
attitude it takes doing it (blunt, warm, impatient), shown to the learner and editable; a **character** is how it
sounds (its voice personality, applied by TTS). They are independent: the role goes to the expert, the
character, voice and delivery mode stay with the client. Each role carries default ones the client can override.

Roles self-register with :func:`register_role`; adding one is a call here (or anywhere imported before use), and
the client picks it up from ``POST /api/expert/participant_roles``.

Nothing here changes a presentation without participants: :func:`with_participants` gives the expert a variant of
its signature (the participants input, a ``speaker`` on each step, a paragraph on how to share the floor) only when
there is someone to speak.
"""
from __future__ import annotations

import random
import re
from dataclasses import asdict, dataclass
from functools import cache
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, create_model

#: The primary presenter, as a speaker: an empty ``speaker``. The model may also write this name for it.
PRESENTER = "presenter"
#: The most participants one presentation takes. The client invites one today; the wire allows a few.
MAX_PARTICIPANTS = 4
DELIVERY_MODES = ("read", "perform", "silent")
#: The longest style (a participant's or the presenter's): a sentence or two, as "feels a bit grumpy today".
MAX_STYLE = 300


@dataclass(frozen=True)
class Role:
    """A pedagogical role: why and how a participant contributes, and the character, voice and delivery mode it
    starts with (the learner may change them; the client remembers their choice per role)."""

    id: str
    label: str
    #: One line for the Invite popup.
    summary: str
    #: For the expert: what this participant does in the conversation, and when.
    purpose: str
    character: str
    voice: str
    mode: str = "read"
    emoji: str = ""
    #: Its attitude and manner in words (shown in the Invite popup, which the learner may change; a custom role's
    #: is the learner's own).
    style: str = ""
    #: The learner names it (and picks its emoji): its name is its role (see the ``custom`` role).
    custom: bool = False


ROLES: dict[str, Role] = {}


def register_role(role: Role) -> Role:
    if not re.fullmatch(r"[a-z][a-z0-9_]{0,23}", role.id):
        raise ValueError(f"role id {role.id!r}: lowercase letters, digits and _, at most 24")
    if role.mode not in DELIVERY_MODES:
        raise ValueError(f"role {role.id!r}: mode must be one of {DELIVERY_MODES}")
    if role.id in ROLES:
        raise ValueError(f"role {role.id!r} already registered")
    ROLES[role.id] = role
    return role


# The defaults are characters and voices of the shared TTS selector (gemini-live-tools), chosen so the role's
# manner suits it and its voice differs from the others'. A test checks they exist there.
for _role in (
    Role("critic", "Critic", "Evaluates the explanation, finds its weak spots, challenges assumptions",
         "You weigh the explanation as it goes: name a step that was asserted rather than shown, an assumption left "
         "unstated, a claim that is vaguer than it should be. Be specific and fair: say what is weak and why it "
         "matters, then let the presenter fix it. Acknowledge a point when it is made well.",
         character="rigor_mind", voice="Rasalgethi", emoji="🧐",
         style="Precise and direct, never harsh: names the exact weak spot, explains why it matters, and gives credit "
               "when it is fixed. Jumps in: tends to wait until an explanation or piece of code is finished, then speaks once."),
    Role("curious_student", "Curious Student", "Asks intuitive questions and why things are done this way",
         "You are learning this alongside the learner. Ask the question a beginner would be too shy to ask: why "
         "this step, why not the obvious thing, what a word means, what would happen if. Ask about what was just "
         "shown, one question at a time; you don't know the answers, and you say so when something clicks.",
         character="giggly", voice="Leda", mode="perform", emoji="🙋",
         style="Eager and a little unsure; thinks aloud, admits confusion openly, and gets excited when it clicks. Jumps in: tends to ask right away, when a new idea, an unexplained step or a leap appears."),
    Role("challenger", "Challenger", "Proposes alternative solutions and discusses their trade-offs",
         "You bring another way to do it: a different algorithm, data structure or design, or a simpler one. Put "
         "it concretely, then weigh it against the presenter's: time, space, simplicity, where each one wins. "
         "Concede when theirs is better, and say why.",
         character="architect", voice="Algieba", emoji="⚔️",
         style="Confident and competitive but fair: argues for its alternative with concrete numbers, and concedes "
               "gracefully. Jumps in: tends to speak up when an approach is chosen or its cost comes up."),
    Role("skeptic", "Skeptic", "Brings counterexamples, edge cases and ways it could fail",
         "You look for where it breaks: an empty or one-element input, duplicates, negatives, overflow, ties, a "
         "concurrent update, a boundary off by one. Give a concrete case and ask what happens. When the presenter "
         "shows it holds, follow up on the next weak spot, or accept it.",
         character="skeptic", voice="Orus", emoji="🤨",
         style="Doubtful and persistent, dry humour: wants to see it hold on a concrete case before it believes it. Jumps in: tends to jump in on a claim that something always works, or a skipped edge case."),
    Role("co_explorer", "Co-Explorer", "Works the solution out together with the presenter",
         "You are working the problem out together with the presenter, as an equal. Offer the next idea, notice a "
         "pattern, try a small example aloud, build on what they just said; sometimes guess and let the presenter "
         "check it. You move the solution forward rather than test it.",
         character="curious", voice="Autonoe", emoji="🧭",
         style="Warm, collaborative and playful: says \"what if we...\", builds on ideas, happy to guess wrong. Jumps in: tends to join in often, guessing the next step or offering \"what if we...\"."),
    Role("interviewer", "Interviewer", "Asks interview-style questions; makes the presenter justify decisions",
         "You are interviewing the presenter as a candidate. Ask them to justify a choice, state the complexity, "
         "compare with the brute force, or handle a follow-up constraint (a larger input, a stream, less memory). "
         "Probe the answer the way an interviewer would, briefly and politely.",
         character="investigator", voice="Erinome", emoji="🎤",
         style="Calm, professional and probing: short questions, follow-ups on vague answers, no hints given away. Jumps in: tends to stay quiet, asking a short question after a decision or a vague answer."),
    # The learner's own: they give it a name (and an emoji), and the name says what it does.
    Role("custom", "Custom", "Your own participant: name it, and it takes part as its name suggests",
         "The learner made you up and named you: your name (in `participants`) is your role. Take part as that name "
         "suggests (a Devil's Advocate argues the other side, a Grumpy Physicist grumbles about units, a Grandma "
         "asks for it in plain words), always in a way that helps the learner understand what is on screen.",
         character="curious", voice="Puck", emoji="✨", custom=True),
):
    register_role(_role)


def roles_payload() -> list[dict]:
    """The roles as the client shows them, in registration order."""
    return [{k: v for k, v in asdict(r).items() if k != "purpose"} for r in ROLES.values()]


class Participant(BaseModel):
    """An invited participant, as a request names it: the id its steps are attributed to, its role and its name."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(pattern=r"^[a-z][a-z0-9_-]{0,23}$")
    role: str = Field(min_length=1, max_length=24)
    name: str = Field(default="", max_length=40)
    #: Its attitude and manner, as the learner set it (else its role's).
    style: str = Field(default="", max_length=MAX_STYLE)


Participants = Annotated[list[Participant], Field(default_factory=list, max_length=MAX_PARTICIPANTS)]


def known(participants: list[Participant]) -> list[Participant]:
    """The participants the expert can cast: a registered role, an id that isn't the presenter's, each id once."""
    seen: set[str] = set()
    out = []
    for p in participants:
        if p.role in ROLES and p.id != PRESENTER and p.id not in seen:
            seen.add(p.id)
            out.append(p)
    return out


def style_of(p: Participant) -> str:
    """A participant's attitude and manner: the learner's words for it, else its role's."""
    return " ".join((p.style or ROLES[p.role].style).split())


def brief(participants: list[Participant]) -> str:
    """The participants, for the expert: one per line as `id: name (role): what they do`, then its attitude."""
    def line(p: Participant) -> str:
        style = style_of(p)
        return (f"{p.id}: {p.name or ROLES[p.role].label} ({ROLES[p.role].label}): {ROLES[p.role].purpose}"
                + (f" Attitude: {style}" if style else ""))
    return "\n".join(line(p) for p in known(participants))


def speaker(value, ids: set[str]) -> str:
    """A step's speaker: a participant's id, or empty for the presenter (its name, or anything unknown)."""
    v = str(value or "").strip().strip("`").lower()
    return v if v in ids else ""


#: What makes the session feel real, for every voice the one model writes (presentations, pairing, quizzes, the chat).
ENSEMBLE = """A real session, not a script: each voice stays the same person throughout (its role, attitude and
manner; what it said before, in `recent_turns` or the conversation, still holds, and it builds on it rather than
starting over). Lines follow from each other: each answers, takes up or reacts to what was just said, never talks past
it. Each line teaches: it adds something the learner did not have a moment ago (a reason, a case, a doubt worth
settling, another way), and no idea is said twice, by the same voice or another."""

#: How a participant's "Jumps in" (its tendency to speak) is read: by every expert whose answers they share.
JUMPS_IN = """A participant's "Jumps in" (in its attitude) is a tendency, not a rule: it shifts how readily it speaks, never decides
for it. Each one still reads the moment: it speaks when its role has something worth adding here, even if it is
usually quiet, and stays quiet when it has nothing, even if it is usually eager.
"""

SHARED_FLOOR = """
Others are in this session with you, listed in `participants` (one per line: `id: name (role): what they do`). The
learner invited them to hear them, so this is a conversation, not a monologue: you are the presenter and lead, each
step is yours unless its `speaker` names a participant, and you write their lines too, in their roles. EVERY
participant usually speaks at least once (unless its "Jumps in" and the moment say it stays quiet), in an exchange: its line (the question a learner would ask, a challenge, a
counterexample, another way to do it, as its role says), then your step answering it, showing the answer rather than
only telling it; in a longer presentation a participant may come back with a follow-up. Place each one where its role
adds the most, about what is on screen at that point, not as a token turn at the start or the end. A participant's
line is one or two short sentences, first person, said to you (by name or not). Keep most steps yours (participants'
lines are about a third to a half of the steps), and end on a step of yours. Each participant speaks with the
attitude its line gives (its `Attitude:`), in what it says and how it says it.
""" + JUMPS_IN + """Several may speak in one reply, each by its own tendency (one critiques, another doubts, a third asks), or only one,
or none: nothing fixes who speaks each time.
But when the learner speaks to a participant (by its name or role: "Curious Student, explain this", "let the Skeptic
answer", "what does the Critic think?"), that participant answers: it takes the floor and says most of the steps,
pointing, writing and stepping the run as you would, in its role's manner (a Curious Student explains as a learner
working it out, a Critic as a reviewer); it speaks FIRST, with no opening line of yours before it (no `plan` said
by you, no handing over, no introducing it), and you only react or close briefly, and the others may stay quiet. Never write a speaker's name or a label like "Skeptic:" inside what is said.
""" + ENSEMBLE


_JUMPS_IN = re.compile(r"\s*\bJumps in:.*$", re.I | re.S)


def voice_style(style: str) -> str:
    """A style as the voice hears it: its "Jumps in" (when it speaks up, not how it sounds) left out."""
    return _JUMPS_IN.sub("", " ".join((style or "").split())).strip()


def presenter_manner(style: str) -> str:
    """Told to the presenter when the learner gave it a style (on top of its voice character); empty when none."""
    style = " ".join((style or "").split())
    return (f"[Your manner as the presenter, as the learner set it: {style}. Let it colour how you say things, never "
            "what is correct. It is the presenter's alone: a participant's lines keep that participant's own character and "
            "attitude, with none of this manner (no accent, mood or habit of it).]") if style else ""


def with_learners_words(question: str, asked: str) -> str:
    """The question to present, with what the learner said in their own words when it is more than the question (a
    chat agent may have reworded it, losing who they asked to speak)."""
    asked = asked.strip()
    if not asked or asked.casefold() in question.casefold():
        return question
    return f"{question}\n\nThe learner's own words (follow them, above all on who should speak): {asked}"


def unheard(steps, participants: list[Participant]) -> list[Participant]:
    """The participants none of ``steps`` gives a line to."""
    spoke = {getattr(s, "speaker", "") for s in steps}
    return [p for p in known(participants) if p.id not in spoke]


def addressed(text: str, participants: list[Participant]) -> list[Participant]:
    """The participants the learner speaks to in ``text``: named by their name, their role's label or their id."""
    t = " ".join(re.sub(r"[_\-]+", " ", text or "").casefold().split())
    out = []
    for p in known(participants):
        names = {p.name, ROLES[p.role].label, p.id, p.role}
        if any(n and re.search(rf"\b{re.escape(' '.join(re.sub(r'[_-]+', ' ', n).casefold().split()))}\b", t) for n in names):
            out.append(p)
    return out


def floor_note(to: list[Participant]) -> str:
    """Told to the model when the learner speaks to participants: they take the floor, under their own ids."""
    names = ", ".join(f"{p.name or ROLES[p.role].label} (`speaker`: `{p.id}`)" for p in to)
    return (f"[The learner is speaking to {names}: that participant answers, so most steps, the explanation itself, are "
            "its own and carry its id as `speaker`. It speaks first: your `plan` (if you have one) stays empty and the "
            "first step is its own, with no line of yours before it (no handing over, no introducing it); you, the "
            "presenter (`speaker` empty), only react or close briefly.]")


def floor_first(steps, to: list[Participant], talk_only) -> list:
    """``steps`` with the presenter's opening lines dropped when the learner spoke to a participant: the steps before
    that participant's first one that only talk (``talk_only(step)``) go, so it speaks first. A step that does
    something (types, draws) stays; so do all of them when none is the participant's."""
    ids = {p.id for p in to}
    first = next((k for k, s in enumerate(steps) if getattr(s, "speaker", "") in ids), None)
    if not first:
        return list(steps)
    return [s for k, s in enumerate(steps) if k >= first or not talk_only(s)]


def holds_floor(steps, to: list[Participant]) -> bool:
    """Whether the participants spoken to say most of the steps."""
    ids = {p.id for p in to}
    return sum(getattr(s, "speaker", "") in ids for s in steps) * 2 >= len(steps) > 0


def monologue(steps, participants: list[Participant]) -> list[Participant]:
    """All the participants, when ``steps`` give none of them a line (a presentation that left them all out, to be
    asked again); else none. One of them heard is a conversation: the learner may have spoken to that one alone."""
    missing = unheard(steps, participants)
    return missing if missing and len(missing) == len(known(participants)) else []


def unheard_note(missing: list[Participant]) -> str:
    """Told to the model asking again, when its answer left participants out."""
    names = ", ".join(f"{p.name or ROLES[p.role].label} (`{p.id}`)" for p in missing)
    return (f"(Your last answer gave no line to {names}. Participants take part: give those whose role has something to "
            "add here a step of their own, set as `speaker`, where it adds the most, and answer it in your next step. One "
            "whose \"Jumps in\" keeps it quiet may stay quiet if the moment gives it nothing.)")


@cache
def spoken(step_model: type[BaseModel]) -> type[BaseModel]:
    """``step_model`` with a ``speaker``: who says the step."""
    return create_model(
        f"Spoken{step_model.__name__}", __base__=step_model,
        speaker=(str, Field(default="", description="who says this step: empty for you, the presenter; or the id of "
                                                    "one of `participants`")),
    )


@cache
def with_participants(sig: type["dspy.Signature"], step_model: type[BaseModel], extra: str = "") -> type["dspy.Signature"]:
    """``sig`` for a presentation with participants: their list as an input, a ``speaker`` on each of its steps
    (``steps: list[step_model]``), and how to share the floor (plus ``extra``, what is particular to this expert)."""
    import dspy   # here, not at the top: the chat imports this module for its roles, and DSPy is slow to load
    return (sig.append("participants", dspy.InputField(desc="who else is in the session, one per line: "
                                                             "`id: name (role): what they do`"), type_=str)
            .with_updated_fields("steps", type_=list[spoken(step_model)])
            .with_instructions(f"{sig.instructions}\n{SHARED_FLOOR}{extra}"))


#: A participant chipping in on a short turn (pairing, a quiz): its line and the presenter's must fit together.
PAIRED = ("Its line and yours make one exchange: it adds something of its own (never your question again in other "
          "words, never the answer to what you ask the learner), and the two follow from each other: when it comes "
          "first, your step takes it up; when it comes after, it reacts to what you said.")

#: How often a short turn (pairing, a quiz question) invites one participant, picked at random, to chip in: left to
#: itself the model keeps short turns its own, and a participant whose tendency rarely fits one is never heard.
CHIP_IN_CHANCE = 0.5


def chip_in_cue(participants: list[Participant], rnd: random.Random | None = None,
                as_what: str = "an extra step, its id as `speaker`") -> str:
    """Now and then, a nudge for one participant to chip in this turn; empty otherwise. A nudge, not an order: it
    speaks if anything here fits it. ``as_what``: how the expert gives it a line."""
    rnd = rnd or random
    cast = known(participants)
    if not cast or rnd.random() >= CHIP_IN_CHANCE:
        return ""
    p = rnd.choice(cast)
    return (f"[Director's note, never said aloud: this turn, give `{p.id}` a short line of its own ({as_what}) "
            "if anything here fits its role even loosely.]")
