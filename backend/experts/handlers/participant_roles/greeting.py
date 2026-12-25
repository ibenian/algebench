"""``POST /api/expert/participant_greeting``: what an invited participant says as it joins.

One short line in its role's spirit and its character's manner, in the learner's language (the handler speaks, so
the reply language applies). Returns ``{"greeting": str}``; on any failure, a plain line of the role's own, so a
participant always says hello.
"""
from __future__ import annotations

import logging
import re

import dspy
from pydantic import ConfigDict, Field

from backend.live_names import SessionContext

from backend.experts.llm_config import scoped_lm
from backend.experts.participants import MAX_STYLE, ROLES
from backend.experts.registry import register_handler

log = logging.getLogger(__name__)

#: A hello is quick: no thinking.
_LM = scoped_lm(reasoning_effort="disable")
_MARKER = re.compile(r"\[\[\s*##.*?##\s*\]\]")


class ParticipantGreetingRequest(SessionContext):
    model_config = ConfigDict(extra="forbid")

    role: str = Field(min_length=1, max_length=24)
    name: str = Field(default="", max_length=40)
    #: The character it speaks as (its label, e.g. "Giggly"): the manner of the hello.
    character: str = Field(default="", max_length=60)
    #: Its attitude and manner, as the learner set it (else its role's).
    style: str = Field(default="", max_length=MAX_STYLE)
    #: What is on screen, in a few words (the lesson and step), for a hello that fits the moment.
    topic: str = Field(default="", max_length=300)


class GreetSig(dspy.Signature):
    """You have just joined a live lesson as an invited participant, beside the presenter and the learner. Say hello
    in ONE short spoken sentence (at most 20 words), first person, in your character's manner and true to your role:
    who you are here (by your `name`, and no other) and what you'll do, said in the manner of `character`. The
    character is only a speaking style, never a name you go by: do not say it. Plain words only: no markdown, no
    emoji, no quotes, no stage directions."""

    name: str = dspy.InputField(desc="your name in this session: the only name you call yourself")
    role: str = dspy.InputField(desc="what you do in the session")
    attitude: str = dspy.InputField(desc="your attitude and manner: let the hello show it")
    character: str = dspy.InputField(desc="a speaking style to take on (its manner and tone); never your name")
    topic: str = dspy.InputField(desc="what the lesson is on now; may be empty")
    greeting: str = dspy.OutputField(desc="the one sentence you say as you join")


def fallback(role_id: str, name: str = "") -> str:
    role = ROLES.get(role_id)
    # Named by the learner, or after its role ("the Skeptic").
    who = f"the {role.label}" if role and name in ("", role.label) else name or "a participant"
    return f"Hi, I'm {who}. Glad to join you!"


@register_handler("participant_greeting", request_model=ParticipantGreetingRequest, speaks=True)
def participant_greeting(req: ParticipantGreetingRequest) -> dict:
    role = ROLES.get(req.role)
    if role is None:
        return {"greeting": fallback(req.role, req.name)}
    try:
        with _LM():
            out = dspy.Predict(GreetSig)(name=req.name or role.label, role=role.purpose,
                                         attitude=" ".join((req.style or role.style).split()),
                                         character=req.character or role.character, topic="\n".join(filter(None, [req.topic, req.team_note()])))
        text = re.sub(r"[*_`#\"“”]", "", _MARKER.sub("", str(out.greeting or ""))).strip().splitlines()[0:1]
        greeting = text[0].strip()[:240] if text else ""
    except Exception:
        log.exception("participant_greeting: the model call failed")
        greeting = ""
    return {"greeting": greeting or fallback(req.role, req.name)}
