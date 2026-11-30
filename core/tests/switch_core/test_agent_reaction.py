"""agent-lives fork: an agent's own working reaction."""

from __future__ import annotations

import pytest

from switch_core import agent_reaction


def test_the_emoji_is_kept_in_metadata_and_carried_over() -> None:
    stored = agent_reaction.with_reaction({"other": 1}, "🔖")
    assert agent_reaction.reaction_in(stored) == "🔖"

    re_registered = agent_reaction.carried_over(stored, {"other": 2})
    assert re_registered == {"other": 2, "reaction_emoji": "🔖"}


def test_no_emoji_leaves_re_registration_alone() -> None:
    assert agent_reaction.carried_over({"other": 1}, {"other": 2}) == {"other": 2}
    assert agent_reaction.carried_over(None, None) is None


def test_clearing_removes_the_key() -> None:
    assert agent_reaction.with_reaction({"reaction_emoji": "🔖"}, None) == {}


@pytest.mark.parametrize("bad", ["", "   ", "two words", "x" * 65])
def test_what_cannot_be_one_emoji_is_refused(bad: str) -> None:
    with pytest.raises(ValueError):
        agent_reaction.normalise(bad)


def test_an_agent_without_an_emoji_works_under_eyes() -> None:
    agent_reaction.forget_all()
    agent_reaction.remember("bookmark", "🔖")
    agent_reaction.remember("hearth-1", None)

    assert agent_reaction.working_reaction("bookmark") == "🔖"
    assert agent_reaction.working_reaction("hearth-1") == "👀"
    assert agent_reaction.working_reaction("never-seen") == "👀"
    assert not agent_reaction.is_known("never-seen")
    agent_reaction.forget_all()
