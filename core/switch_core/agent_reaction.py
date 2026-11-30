"""agent-lives fork: an agent's own "seen it" reaction.

Where every agent posts through one bot (Discord), each turn used to put the
same 👀 on the message being answered. An agent may pick its own emoji instead
(`set_my_reaction`), which is tried on the platform before it is kept, so one
the platform refuses is reported to the agent rather than discovered by eye.

It lives in the agent's metadata, not a column, so no migration is needed;
re-registration, which rewrites the metadata, carries it over. The platform
adapter reads it from a per-process record filled when it is set and when a
turn's mark is first drawn (`remember`), since the adapter has no database.
"""

from __future__ import annotations

from typing import Any

REACTION_KEY = "reaction_emoji"
DEFAULT_WORKING_REACTION = "👀"

_MAX_LENGTH = 64

# agent name -> its emoji, or None for "uses the default". A name missing here
# has not been looked up in this process yet.
_known: dict[str, str | None] = {}


def reaction_in(metadata: dict[str, Any] | None) -> str | None:
    """The agent's chosen emoji, if it has one."""
    if not isinstance(metadata, dict):
        return None
    value = metadata.get(REACTION_KEY)
    return value if isinstance(value, str) and value else None


def with_reaction(metadata: dict[str, Any] | None, emoji: str | None) -> dict[str, Any]:
    """A copy of `metadata` with the emoji set, or removed for None."""
    out = dict(metadata) if isinstance(metadata, dict) else {}
    if emoji:
        out[REACTION_KEY] = emoji
    else:
        out.pop(REACTION_KEY, None)
    return out


def carried_over(
    old: dict[str, Any] | None, new: dict[str, Any] | None
) -> dict[str, Any] | None:
    """`new` metadata, keeping the emoji `old` had: the agent's client does not
    know about it, so re-registering must not drop it."""
    emoji = reaction_in(old)
    if emoji is None or reaction_in(new) is not None:
        return new
    return with_reaction(new, emoji)


def normalise(emoji: str) -> str:
    """The emoji as it will be sent, or ValueError for what cannot be one."""
    value = emoji.strip()
    if not value:
        raise ValueError("Give an emoji, such as 🔖.")
    if len(value) > _MAX_LENGTH or any(ch.isspace() for ch in value):
        raise ValueError(
            f"{emoji!r} is not a single emoji. Give one emoji, such as 🔖, "
            "or a server emoji as name:id."
        )
    return value


def remember(agent_name: str, emoji: str | None) -> None:
    _known[agent_name] = emoji


def is_known(agent_name: str) -> bool:
    return agent_name in _known


def working_reaction(agent_name: str) -> str:
    """What this agent's working mark looks like: its own emoji, or 👀."""
    return _known.get(agent_name) or DEFAULT_WORKING_REACTION


def forget_all() -> None:
    """For tests."""
    _known.clear()
