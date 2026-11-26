"""``POST /api/expert/participant_roles``: the roles that can be invited, for the Invite popup.

Returns ``{"roles": [{id, label, summary, character, voice, mode, emoji}]}``, in registration order. No LM call: the
roles are :data:`backend.experts.participants.ROLES`, the one list the experts and the client share.
"""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict

from backend.experts.participants import roles_payload
from backend.experts.registry import register_handler


class ParticipantRolesRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")


@register_handler("participant_roles", request_model=ParticipantRolesRequest, requires_experts=False)
def participant_roles(req: ParticipantRolesRequest) -> dict:
    return {"roles": roles_payload()}
