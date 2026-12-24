"""Session contributors in the normal chat: one Gemini reply that may speak in several voices.

The learner can invite AI contributors (Critic, Curious Student, ...) into the session; walk-throughs already give
them lines (``backend/experts/participants.py``). Here the ordinary chat reply does too, the same way: ONE model
call role-plays the main AI and the invited contributors, using the shared conversation.

* **Context.** The client's live chat context carries ``runtime.sessionContributors`` (who is invited, their role,
  character and whether muted). :func:`contributors_section` turns it, with each role's instructions from the shared
  role registry, into the ``## Session Contributors`` section of the system prompt (so the CTX inspector shows it).
* **Format.** The model marks a contributor's line with ``[SPEAKER: <id>]`` on its own line, and the main AI's with
  ``[SPEAKER: main]``; text before the first marker is the main AI's. Without markers a reply is the main AI's alone,
  exactly as before.
* **The presenter muted.** The learner may mute the main AI's own voice: the first unmuted contributor then stands in
  for it (the client marks it ``presenting``). It is not listed as a separate voice; the main AI speaks as it, in its
  character, and the client gives the main AI's lines to it. A marker naming it is read as the main AI's.
* **Parsing.** :func:`split_reply` turns a reply into the presentation's own shape, ``steps: [{say, speaker}]``
  (``speaker`` empty for the main AI), keeping only invited, unmuted contributors: a muted, removed or unknown
  speaker's lines are dropped, never shown or voiced. The markers never reach the text shown or spoken.
"""
from __future__ import annotations

import logging
import re

from backend.live_names import presence
from backend.experts.participants import ENSEMBLE, MAX_STYLE, PRESENTER, ROLES

log = logging.getLogger(__name__)

#: The main AI, as a speaker marker. ``presenter`` and an empty marker are read as it too.
MAIN = "main"
_MAIN_NAMES = {MAIN, PRESENTER, "ai", "main_ai", "assistant", "tutor", ""}
#: The most contributors a context may list (the client's session holds at most four).
MAX_CONTRIBUTORS = 8
_ID = re.compile(r"^[a-z][a-z0-9_-]{0,23}$")
#: A speaker marker: ``[SPEAKER: critic]``, anywhere in a line (it ends the line's text before it).
MARKER = re.compile(r"\[\s*SPEAKER\s*:\s*([^\]\n]{0,60})\]", re.I)
#: What is left of a malformed marker (``[SPEAKER critic]``): never shown or spoken.
_LOOSE = re.compile(r"\[\s*SPEAKER\b[^\]\n]{0,60}\]", re.I)


def _key(text) -> str:
    """A name as a key: lower case, spaces, dashes and underscores alike."""
    return re.sub(r"[\s_-]+", "_", str(text or "").strip().strip("`*").casefold()).strip("_")


def contributors(runtime) -> list[dict]:
    """The invited contributors the client sent (``runtime.sessionContributors``), checked: a known role, a safe id,
    each id once. Each is ``{id, role, name, character, muted}``."""
    raw = (runtime or {}).get("sessionContributors") if isinstance(runtime, dict) else None
    out, seen, lead = [], set(), False
    for c in raw if isinstance(raw, list) else []:
        if not isinstance(c, dict):
            continue
        cid, role = str(c.get("id") or ""), str(c.get("role") or "")
        if not _ID.match(cid) or role not in ROLES or cid in seen or _key(cid) in _MAIN_NAMES:
            continue
        seen.add(cid)
        muted = bool(c.get("muted"))
        # One stands in for the muted presenter at most, and never a muted one.
        presenting = bool(c.get("presenting")) and not muted and not lead
        lead = lead or presenting
        out.append({"id": cid, "role": role, "name": str(c.get("name") or ROLES[role].label)[:40],
                    "character": str(c.get("character") or "")[:60], "muted": muted, "presenting": presenting,
                    "style": " ".join(str(c.get("style") or ROLES[role].style).split())[:MAX_STYLE]})
    return out[:MAX_CONTRIBUTORS]


def contributors_section(runtime) -> str:
    """The ``## Session Contributors`` section of the chat's system prompt; empty when no one is invited."""
    live = presence(runtime.get("liveVoice"), runtime.get("liveCharacter")) if isinstance(runtime, dict) else ""
    every = contributors(runtime)
    lead = next((c for c in every if c["presenting"]), None)
    cs = [c for c in every if not c["presenting"]]
    if not cs:
        return live + (_lead_section(lead) if lead else "")
    lines = []
    for c in cs:
        role = ROLES[c["role"]]
        state = "MUTED: in the session, but says nothing" if c["muted"] else "unmuted"
        character = f" Character (personality and manner of speaking, never a name it goes by): {c['character']}." if c["character"] else ""
        attitude = f" Attitude: {c['style']}" if c["style"] else ""
        lines.append(f"- `{c['id']}`: {c['name']} ({role.label}), {state}. Role: {role.purpose}{attitude}{character}")
    speaking = [c for c in cs if not c["muted"]]
    example = speaking[0]["id"] if speaking else "critic"
    return f"""
## Session Contributors
Besides you and the learner, the learner has invited these AI contributors into the conversation. You are one model
playing every written voice: you write their lines too, in the same reply. Everyone knows the other members by
their exact display names. Use those names to address one another. The usual tutor is called Presenter.
{chr(10).join(lines)}

How the conversation goes:
- You, the main AI, remain the primary participant. An unmuted contributor speaks when its role has something worth
  adding here (a question a learner would ask, a challenge, a counterexample, another way, a reply to what another
  said), never just because it is present. Not every contributor speaks in every reply, you need not speak in every
  reply either, and a reply may be a single contributor's alone. No round-robin, no repeating what was said.
- A contributor's "Jumps in" (in its attitude) is a tendency, not a rule: it shifts how readily it speaks, never
  decides for it. It still reads the moment: it speaks when its role has something worth adding here, even if it is
  usually quiet, and stays quiet when it has nothing, even if it is usually eager.
- Several contributors may speak in one reply, each by its own tendency (one critiques, another doubts, a third
  asks), or only one, or none: nothing fixes who speaks each time.
- Each contributor stays true to its role, its attitude and its character, and to nothing else: never your own
  manner, accent or words (the learner's style for you is yours alone). Lines are short, natural and useful to the learner,
  in the reply language (every contributor speaks it).
- When the learner speaks to a contributor by its display name or role ("Critic, what do you think?"), that
  contributor answers, and you do not answer for it. It jumps straight in: the reply STARTS with its marker, with no
  line of yours before it (no "Good question", no handing over, no introducing it). After it the conversation goes on
  as always: you or another contributor may reply to what it said (answer its question, push back, build on it).
- A MUTED contributor never speaks. If the learner speaks to one, say briefly that it is muted and can be unmuted
  from the session strip; never unmute it yourself and never speak for it.
- No one else speaks: a contributor not listed here (never invited, or removed) says nothing.
{ENSEMBLE.replace("`recent_turns` or the conversation", "the conversation")}

Format: put a contributor's line after a marker on a line of its own, `[SPEAKER: {example}]`; `[SPEAKER: main]`
switches back to you. Text before the first marker is yours, and a reply may start with a contributor's marker.
Use only the ids listed above, unmuted, and only for spoken lines; never write labels like "Critic:" in the text.
A reply with no markers is all yours. Earlier replies in the conversation use the same markers: they say who said
what, so a contributor can follow up on its own words or answer another's.
""" + (_lead_section(lead) if lead else "") + live


def _lead_section(c: dict) -> str:
    """What the prompt says when the learner muted the main AI's usual voice and a contributor stands in for it."""
    character = f", in its character ({c['character']}: personality and manner of speaking, never a name you go by)" if c["character"] else ""
    return f"""
## Presenting voice
The learner muted the usual presenter voice; the {c['name']} presents in its place. You, the main AI, speak as it{character}:
your lines are said in its voice. You keep the main AI's job (answer, explain, use the tools); its {ROLES[c['role']].label}
role{f" and its attitude ({c['style']})" if c['style'] else ""} only colour how you say it. It is not a separate voice: never write a `[SPEAKER: {c['id']}]` line.
"""


def presenter_style(runtime) -> str:
    """The presenter's style as the learner wrote it (``runtime.presenterStyle``), one line; empty when none."""
    raw = (runtime or {}).get("presenterStyle") if isinstance(runtime, dict) else None
    return " ".join(str(raw or "").split())[:MAX_STYLE]


def presenter_style_section(runtime) -> str:
    """The ``## Your manner`` section: the learner's style for the presenter, on top of its character. Empty when none."""
    style = presenter_style(runtime)
    if not style:
        return ""
    return f"""
## Your manner
The learner gave you, the presenter, this style, on top of your voice character: {style}
Let it colour how you speak (tone, mood, word choice, a remark now and then), never what is correct or what you do.
It is yours alone, in your own lines: a contributor's lines keep that contributor's own character and attitude, with
none of this manner (no accent, mood or habit of it).
It never makes you speak when you otherwise would not: when the learner speaks to a contributor, that contributor
answers first and you say nothing before it, not even a remark in this manner.
"""


def _speaker(raw: str, cs: list[dict]) -> str | None:
    """Who a marker names: "" for the main AI, a contributor's id, or None when it names no one who may speak."""
    k = _key(raw)
    if k in _MAIN_NAMES:
        return ""
    for c in cs:
        if k in {_key(c["id"]), _key(c["role"]), _key(c["name"]), _key(ROLES[c["role"]].label), _key(c["character"])}:
            # The stand-in for the muted presenter is the main AI: its lines are the main AI's.
            return None if c["muted"] else "" if c["presenting"] else c["id"]
    return None


def strip_markers(text: str) -> str:
    """``text`` without speaker markers (a reply shown as one voice)."""
    return re.sub(r"\n{3,}", "\n\n", _LOOSE.sub("", MARKER.sub("", text or ""))).strip()


def split_reply(text: str, runtime) -> tuple[list[dict] | None, str]:
    """A reply, split by its speaker markers: ``(steps, plain)``. ``steps`` is ``[{say, speaker}]`` in order (a
    speaker's consecutive lines joined), or None when no contributor speaks in it (a one-voice reply, as before);
    ``plain`` is the reply's text without markers, with only the lines that may be shown."""
    if not text or not MARKER.search(text):
        return None, re.sub(r"\n{3,}", "\n\n", _LOOSE.sub("", text or "")).strip()
    cs = contributors(runtime)
    parts = MARKER.split(text)
    steps: list[dict] = []
    segments = [("", parts[0])] + [(parts[i], parts[i + 1]) for i in range(1, len(parts) - 1, 2)]
    for k, (raw, say) in enumerate(segments):
        say = re.sub(r"\n{3,}", "\n\n", _LOOSE.sub("", say)).strip()
        who = "" if k == 0 else _speaker(raw, cs)
        if who is None:
            if say:
                log.info("chat: dropped a line by %r (not an invited, unmuted contributor)", raw)
            continue
        if not say:
            continue
        if steps and steps[-1]["speaker"] == who:
            steps[-1]["say"] += "\n\n" + say
        else:
            steps.append({"say": say, "speaker": who})
    plain = "\n\n".join(s["say"] for s in steps)
    if not any(s["speaker"] for s in steps):
        return None, plain
    return steps, plain
