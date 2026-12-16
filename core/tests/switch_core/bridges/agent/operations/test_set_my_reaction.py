"""agent-lives fork: `set_my_reaction` keeps an emoji only once the messaging
app has accepted it."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from switch_core import agent_reaction
from switch_core.bridges.agent.operations import definitions as ops
from switch_core.bridges.agent.operations.callctx import CallContext, call_context
from switch_core.db.models import Agent

ROOM_ID = "room-1"


class _FakeAdapter:
    def __init__(self, refuse: set[str]) -> None:
        self.refuse = refuse
        self.tried: list[tuple[str, str]] = []

    async def test_reaction(self, channel_id: str, emoji: str) -> None:
        self.tried.append((channel_id, emoji))
        if emoji in self.refuse:
            raise ValueError(f"Discord refused {emoji} as a reaction: Unknown Emoji.")


class _FakeCore:
    bridge_type = "discord"

    def __init__(self, adapter: _FakeAdapter) -> None:
        self.adapter = adapter

    def _find_channel(self, room_id: str | None = None) -> str | None:
        return "555" if room_id == ROOM_ID else None


def _wire(env: dict, refuse: set[str]) -> _FakeAdapter:
    adapter = _FakeAdapter(refuse)
    env["protocol"].collab_lifecycle = SimpleNamespace(
        bridges_for_tenant=lambda tenant_id: [_FakeCore(adapter)]
    )
    return adapter


async def _stored(env: dict) -> str | None:
    async with env["session_factory"]() as session:
        agent = await session.get(Agent, env["agent_id"])
        assert agent is not None
        return agent_reaction.reaction_in(agent.metadata_)


async def test_an_accepted_emoji_is_kept(env: dict) -> None:
    agent_reaction.forget_all()
    adapter = _wire(env, refuse=set())
    with call_context(
        CallContext(agent_id=env["agent_id"], session_key=None, session=None)
    ):
        result = await ops.set_my_reaction(emoji=" 🔖 ", room_id=ROOM_ID)

    assert result == {"emoji": "🔖", "tested_on": ["discord"]}
    assert adapter.tried == [("555", "🔖")]
    assert await _stored(env) == "🔖"
    assert agent_reaction.working_reaction("claude-code.alice") == "🔖"
    agent_reaction.forget_all()


async def test_a_refused_emoji_is_reported_and_not_kept(env: dict) -> None:
    agent_reaction.forget_all()
    _wire(env, refuse={"🦄"})
    with call_context(
        CallContext(agent_id=env["agent_id"], session_key=None, session=None)
    ):
        with pytest.raises(ValueError, match="Unknown Emoji"):
            await ops.set_my_reaction(emoji="🦄", room_id=ROOM_ID)

    assert await _stored(env) is None
    assert not agent_reaction.is_known("claude-code.alice")


async def test_a_room_off_the_messaging_app_is_refused(env: dict) -> None:
    adapter = _wire(env, refuse=set())
    with call_context(
        CallContext(agent_id=env["agent_id"], session_key=None, session=None)
    ):
        with pytest.raises(ValueError, match="not on a messaging app"):
            await ops.set_my_reaction(emoji="🔖", room_id="elsewhere")

    assert adapter.tried == []
    assert await _stored(env) is None
