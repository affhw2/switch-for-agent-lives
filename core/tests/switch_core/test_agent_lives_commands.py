"""agent-lives fork: schedules and agents can send room commands (`!reset`)."""

from types import SimpleNamespace

from switch_core.bridges.agent.protocol.agent_core import _agent_room_command
from switch_core.room_schedules import scheduled_command


def _schedule(text: str) -> SimpleNamespace:
    return SimpleNamespace(text=text)


def test_scheduled_reset_targets_the_addressed_agents() -> None:
    assert scheduled_command(_schedule("!reset"), ["hearth-1"]) == (
        "reset",
        "@hearth-1",
    )


def test_scheduled_command_keeps_targets_already_named() -> None:
    assert scheduled_command(_schedule("!reset @hearth-1"), ["hearth-1"]) == (
        "reset",
        "@hearth-1",
    )


def test_scheduled_command_adds_missing_targets_first() -> None:
    assert scheduled_command(_schedule("!reset @wire-1"), ["hearth-1", "wire-1"]) == (
        "reset",
        "@hearth-1 @wire-1",
    )


def test_scheduled_plain_text_is_not_a_command() -> None:
    assert scheduled_command(_schedule("breakfast in Earth"), ["hearth-1"]) is None


def test_scheduled_unknown_bang_word_is_not_a_command() -> None:
    assert scheduled_command(_schedule("!important news"), ["hearth-1"]) is None


def test_agent_reset_is_a_command() -> None:
    assert _agent_room_command("  !reset @hearth-1 ") == ("reset", "@hearth-1")


def test_agent_message_is_not_a_command() -> None:
    assert _agent_room_command("saved, clear me") is None
    assert _agent_room_command("!important") is None
