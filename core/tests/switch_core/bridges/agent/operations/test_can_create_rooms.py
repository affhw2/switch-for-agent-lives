"""agent-lives fork: an agent creates rooms only with "Can create rooms" on.

`create_room`, `create_room_from_yaml` and `run_template` all create rooms
as the agent's owner; without the setting each is refused before anything is
made, and a re-registering client keeps the setting.
"""

from __future__ import annotations

import pytest
from sqlalchemy import select

from switch_core.agent_room_creation import (
    CAN_CREATE_ROOMS_KEY,
    can_create_rooms_in,
    carried_over,
    with_can_create_rooms,
)
from switch_core.bridges.agent.operations import definitions as ops
from switch_core.bridges.agent.operations.callctx import CallContext, call_context
from switch_core.db.models import Agent, Room


async def _turn_off(env: dict) -> None:
    async with env["session_factory"]() as session:
        agent = await session.get(Agent, env["agent_id"])
        assert agent is not None
        agent.metadata_ = with_can_create_rooms(agent.metadata_, False)
        await session.commit()


async def _room_names(env: dict) -> list[str]:
    async with env["session_factory"]() as session:
        return list((await session.execute(select(Room.name))).scalars())


async def test_create_room_is_refused_without_it(env: dict) -> None:
    await _turn_off(env)
    with call_context(
        CallContext(agent_id=env["agent_id"], session_key=None, session=None)
    ):
        with pytest.raises(PermissionError, match="Can create rooms"):
            await ops.create_room(
                name="nope", description="d", agent_names=["claude-code.alice"]
            )
    assert "nope" not in await _room_names(env)


async def test_create_room_from_yaml_is_refused_without_it(env: dict) -> None:
    await _turn_off(env)
    with call_context(
        CallContext(agent_id=env["agent_id"], session_key=None, session=None)
    ):
        with pytest.raises(PermissionError, match="Can create rooms"):
            await ops.create_room_from_yaml(
                "name: nope-yaml\ndescription: d\nagents: [claude-code.alice]\n"
            )
    assert "nope-yaml" not in await _room_names(env)


async def test_an_agent_with_it_passes_the_check(env: dict) -> None:
    # Creating rooms with it on is covered by test_create_room_from_yaml.py,
    # whose agents all have it.
    await ops._require_room_creation(env["agent_id"])


def test_the_setting_reads_and_writes_only_its_key() -> None:
    assert can_create_rooms_in(None) is False
    assert can_create_rooms_in({}) is False
    assert can_create_rooms_in({CAN_CREATE_ROOMS_KEY: "yes"}) is False
    on = with_can_create_rooms({"other": 1}, True)
    assert on == {"other": 1, CAN_CREATE_ROOMS_KEY: True}
    assert with_can_create_rooms(on, False) == {"other": 1}


def test_re_registering_keeps_it() -> None:
    old = {CAN_CREATE_ROOMS_KEY: True, "client_declaration": {}}
    assert carried_over(old, {"known_agent_type": "x"}) == {
        "known_agent_type": "x",
        CAN_CREATE_ROOMS_KEY: True,
    }
    assert carried_over(old, None) == {CAN_CREATE_ROOMS_KEY: True}
    assert carried_over({}, {"a": 1}) == {"a": 1}
    assert carried_over(None, None) is None
