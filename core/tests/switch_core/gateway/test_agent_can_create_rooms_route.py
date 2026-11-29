"""agent-lives fork: the gateway route that turns an agent's "Can create
rooms" setting on and off.

Only the agent's owner may change it, it is off for a new agent, it keeps the
agent's other metadata, and the agent detail reports it.
"""

from __future__ import annotations

from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from switch_core.agent_room_creation import can_create_rooms_in
from switch_core.bridges.agent.protocol.agent_connections import AgentConnectionRegistry
from switch_core.db.models import Agent, User
from switch_core.db.stores.agent_session_store import AgentSessionStore
from switch_core.db.stores.agent_store import AgentStore
from switch_core.db.stores.room_role_store import RoomRoleStore
from switch_core.db.stores.room_store import RoomStore
from switch_core.db.stores.user_store import UserStore
from switch_core.gateway.agents import update_can_create_rooms
from switch_core.gateway.schemas import AgentDetail, UpdateAgentCanManageAgentsRequest
from tests.switch_core.gateway.agent_route_harness import (
    SERVICES_ON,
    add_agent,
    add_user,
    is_admin,
)


async def _set(
    session: AsyncSession, agent_id: str, user: User, enabled: bool
) -> AgentDetail:
    return await update_can_create_rooms(
        agent_id,
        UpdateAgentCanManageAgentsRequest(enabled=enabled),
        session,
        AgentStore(),
        RoomStore(),
        UserStore(),
        SimpleNamespace(  # type: ignore[arg-type]
            agent_session_store=AgentSessionStore(),
            room_role_store=RoomRoleStore(),
            connections=AgentConnectionRegistry(),
        ),
        user,
        await is_admin(session, user),
        SERVICES_ON,  # type: ignore[arg-type]
    )


async def _agent(session: AsyncSession, agent_id: str) -> Agent:
    agent = await session.get(Agent, agent_id, populate_existing=True)
    assert agent is not None
    return agent


async def test_is_off_for_a_new_agent(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with session_factory() as session:
        owner = await add_user(session, name="owner")
        agent = await add_agent(session, name="helper", owner_id=owner.id)
        await session.commit()
        assert can_create_rooms_in((await _agent(session, agent.id)).metadata_) is False


async def test_the_owner_turns_it_on_and_off_keeping_other_metadata(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with session_factory() as session:
        owner = await add_user(session, name="owner")
        agent = await add_agent(session, name="helper", owner_id=owner.id)
        agent.metadata_ = {"known_agent_type": "claude_code"}
        await session.flush()

        detail = await _set(session, agent.id, owner, True)
        assert detail.can_create_rooms is True
        stored = (await _agent(session, agent.id)).metadata_
        assert can_create_rooms_in(stored) is True
        assert stored["known_agent_type"] == "claude_code"

        detail = await _set(session, agent.id, owner, False)
        assert detail.can_create_rooms is False
        assert (await _agent(session, agent.id)).metadata_ == {
            "known_agent_type": "claude_code"
        }


@pytest.mark.parametrize("role", ["user", "admin"])
async def test_nobody_else_may_change_it_not_even_an_admin(
    session_factory: async_sessionmaker[AsyncSession], role: str
) -> None:
    async with session_factory() as session:
        owner = await add_user(session, name="owner")
        other = await add_user(session, name="other", role=role)
        agent = await add_agent(session, name="helper", owner_id=owner.id)

        with pytest.raises(HTTPException) as refused:
            await _set(session, agent.id, other, True)

        assert refused.value.status_code == 403
        assert can_create_rooms_in((await _agent(session, agent.id)).metadata_) is False


async def test_an_unknown_agent_is_not_found(
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with session_factory() as session:
        owner = await add_user(session, name="owner")
        with pytest.raises(HTTPException) as refused:
            await _set(session, "no-such-agent", owner, True)
        assert refused.value.status_code == 404
