"""What Windows asks of the files: names that are devices and files held for a moment."""

import time
from pathlib import Path

import pytest

from volleyscore_renderer.windows_files import (
    is_reserved_name,
    output_name,
    retry_on_permission,
    write_safely,
)


@pytest.mark.parametrize(
    "name",
    [
        "CON",
        "con",
        "PRN",
        "Aux",
        "NUL",
        "COM1",
        "com9",
        "LPT1",
        "lpt9",
        "COM¹",
        "LPT²",
        "COM³",
        "nul.txt",
        "CON .x",
        "aux ",
    ],
)
def test_reserved(name):
    assert is_reserved_name(name)


@pytest.mark.parametrize(
    "name", ["Contra", "COM0", "COM10", "LPT0", "aux1", "partido", "a.con", "", "CONSOLE"]
)
def test_not_reserved(name):
    assert not is_reserved_name(name)


@pytest.mark.parametrize("chosen, expected", [("CON", "_CON"), ("com¹.set", "_com¹.set"), ("Set 1", "Set 1")])
def test_a_reserved_output_name_gets_a_prefix(chosen, expected):
    assert output_name(chosen, "P") == expected


def test_retry_returns_the_result(monkeypatch):
    monkeypatch.setattr(time, "sleep", lambda seconds: None)
    assert retry_on_permission(lambda: 7, 3, 0.1) == 7


def test_retry_waits_between_denials(monkeypatch):
    waits, calls = [], []
    monkeypatch.setattr(time, "sleep", waits.append)

    def operation():
        calls.append(1)
        if len(calls) < 3:
            raise PermissionError
        return "ok"

    assert retry_on_permission(operation, 5, 0.25) == "ok"
    assert len(calls) == 3
    assert waits == [0.25, 0.25]


def test_retry_gives_up_with_the_last_denial(monkeypatch):
    waits, calls = [], []
    monkeypatch.setattr(time, "sleep", waits.append)

    def operation():
        calls.append(1)
        raise PermissionError

    with pytest.raises(PermissionError):
        retry_on_permission(operation, 4, 0.1)
    assert len(calls) == 4
    assert len(waits) == 3


def test_retry_only_waits_for_denials(monkeypatch):
    monkeypatch.setattr(time, "sleep", lambda seconds: pytest.fail("it must not wait"))

    def operation():
        raise FileNotFoundError

    with pytest.raises(FileNotFoundError):
        retry_on_permission(operation, 4, 0.1)


def test_write_safely_creates_the_folder(tmp_path: Path):
    path = tmp_path / "a" / "b.json"
    write_safely(path, b"new")
    assert path.read_bytes() == b"new"
    assert [item.name for item in path.parent.iterdir()] == ["b.json"]
