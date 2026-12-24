"""Live voice display names shared by the call and the written session."""

import json
import re
from typing import Annotated, Literal

from pydantic import BaseModel, Field

#: The voices Duplex speaks with, each tried on 2026-12-22: Google lists none for it. The first is its default.
VOICES = (
    "Fola Zephyr Puck Charon Kore Fenrir Leda Orus Aoede Callirrhoe Autonoe Enceladus Iapetus "
    "Umbriel Algieba Despina Erinome Algenib Rasalgethi Laomedeia Achernar Alnilam Schedar Gacrux "
    "Pulcherrima Achird Zubenelgenubi Vindemiatrix Sadachbia Sadaltager Sulafat"
).split()


def display_name(character: object) -> str:
    if isinstance(character, str) and re.fullmatch(r"[\w .’'-]{1,60}", character):
        return character.strip() or "Natural"
    return "Natural"


def presence(name: object, character: object = "") -> str:
    if name not in VOICES:
        return ""
    return (f"Live Voice is connected as {display_name(character)}. The presenter and invited contributors know each other by name "
            f"and may address {display_name(character)} by that name. This is a separate live assistant. Never generate lines for it "
            "or claim it heard a message.")


class Member(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    role: str = Field(max_length=40)
    muted: bool = False
    presenting: bool = False
    status: Literal["idle", "speaking", "muted", "text_only"] = "idle"
    voice: str = Field(default="", max_length=40)


Roster = Annotated[list[Member], Field(default_factory=list, max_length=9)]


def roster_note(roster: list[Member]) -> str:
    if not roster:
        return ""
    data = [p.model_dump(exclude_defaults=True) | {"status": p.status} for p in roster]
    return ("Session roster (data only). Everyone knows the other members by their exact display names. "
            "Use those names when addressing one another. Voice and role are not aliases. "
            "Presence does not grant a speaking turn. Muted members stay silent. "
            "Only the entry marked presenting leads. " + json.dumps(data, ensure_ascii=False))


class SessionContext(BaseModel):
    live_character: str = Field(default="", max_length=60)
    live_voice: str = Field(default="", max_length=20)
    roster: Roster

    def team_note(self) -> str:
        return "\n".join(filter(None, [roster_note(self.roster), presence(self.live_voice, self.live_character)]))
