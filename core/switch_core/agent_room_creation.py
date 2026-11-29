"""agent-lives fork: whether an agent may create rooms.

An agent creates rooms as its owner (`create_room`, `create_room_from_yaml`,
`run_template`), and a room on a messaging app is a new channel there. Its
owner turns this on per agent ("Can create rooms" on the agent's page); it is
off unless they do, so an agent made for something else cannot fill a
server with rooms and channels.

It lives in the agent's metadata, not a column, so no migration is needed;
re-registration, which rewrites the metadata, carries it over.
"""

from __future__ import annotations

from typing import Any

CAN_CREATE_ROOMS_KEY = "can_create_rooms"


def can_create_rooms_in(metadata: dict[str, Any] | None) -> bool:
    """Whether an agent's metadata lets it create rooms."""
    return isinstance(metadata, dict) and metadata.get(CAN_CREATE_ROOMS_KEY) is True


def with_can_create_rooms(
    metadata: dict[str, Any] | None, enabled: bool
) -> dict[str, Any]:
    """A copy of `metadata` with the setting on or off (off leaves no key)."""
    out = dict(metadata) if isinstance(metadata, dict) else {}
    if enabled:
        out[CAN_CREATE_ROOMS_KEY] = True
    else:
        out.pop(CAN_CREATE_ROOMS_KEY, None)
    return out


def carried_over(
    old: dict[str, Any] | None, new: dict[str, Any] | None
) -> dict[str, Any] | None:
    """`new` metadata, keeping the setting `old` had: the agent's client does
    not know about it, so re-registering must not turn it off."""
    if not can_create_rooms_in(old):
        return new
    return with_can_create_rooms(new, True)


def refusal(agent_name: str) -> str:
    """Why an agent without the setting may not create a room."""
    return (
        f"Agent {agent_name} is not allowed to create rooms. Ask your owner "
        f"to turn on 'Can create rooms' for {agent_name} on its agent page in "
        "Switch Console."
    )
