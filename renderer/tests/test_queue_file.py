"""`cola.json` on its own: what is written, what is read back and which entries are refused."""

import json
from pathlib import Path

import pytest

from volleyscore_renderer import queue_file
from volleyscore_renderer.image_adjustments import NO_ADJUSTMENTS, ImageAdjustments
from volleyscore_renderer.queue_file import Entry, Order, parse, read, write
from volleyscore_renderer.size_limit import BALANCED, HIGH, SizeLimit

JOB_ID = "0123456789abcdef0123456789abcdef"


def saved(**changes) -> dict:
    return {
        "id": JOB_ID,
        "state": "waiting",
        "projectId": "p1",
        "projectName": "Partido",
        "video": r"C:\Vídeos\set1.mp4",
        "videoSize": 1000,
        "videoModified": 2000,
        "folder": r"C:\Vídeos",
        "name": "Set 1",
        "quality": "high",
        "maxBytes": 500_000_000,
        "mode": "slow",
        "shortSide": 720,
        "partial": None,
    } | changes


def test_an_entry_and_back():
    entry = parse(saved())
    assert entry == Entry(
        JOB_ID, "p1", "waiting",
        Order(None, "Partido", Path(r"C:\Vídeos\set1.mp4"), Path(r"C:\Vídeos"), "Set 1", HIGH,
              SizeLimit(500_000_000, slow=True), 720),
        (1000, 2000), None,
    )  # fmt: skip
    assert entry.saved() == saved()


def test_without_size_limit():
    entry = parse(saved(maxBytes=None, mode="fast", shortSide=None, quality="balanced"))
    assert (entry.order.size_limit, entry.order.quality) == (None, BALANCED)
    assert entry.saved()["maxBytes"] is None and entry.saved()["mode"] == "fast"


def test_image_adjustments():
    image = {"brightness": 30, "contrast": 0, "shadows": -5, "saturation": 0, "temperature": 0}
    entry = parse(saved(image=image))
    assert entry.order.image == ImageAdjustments(brightness=30, shadows=-5)
    assert entry.saved() == saved(image=image)


def test_queue_from_before_the_image_adjustments():
    entry = parse(saved())
    assert entry.order.image == NO_ADJUSTMENTS and "image" not in entry.saved()


def test_the_unfinished_file_only_if_it_is_text():
    assert parse(saved(partial=r"C:\Vídeos\Set 1.partial.mp4")).partial == r"C:\Vídeos\Set 1.partial.mp4"
    assert parse(saved(partial=3)).partial is None
    entry = saved()
    del entry["partial"]
    assert parse(entry).partial is None


@pytest.mark.parametrize("changes", [
    {"id": "../../otro"},
    {"id": JOB_ID.upper()},
    {"id": 7},
    {"quality": "ultra"},
    {"mode": "medium"},
    {"maxBytes": 0},
    {"maxBytes": True},
    {"videoSize": "1000"},
    {"videoModified": False},
    {"shortSide": "720"},
    {"shortSide": 720, "maxBytes": None},
    {"projectName": None},
    {"video": 3},
    {"state": "done"},
    {"image": {"brightness": 101}},
    {"image": 30},
])  # fmt: skip
def test_entries_that_are_not_valid(changes):
    assert parse(saved(**changes)) is None


def test_an_entry_without_a_field():
    entry = saved()
    del entry["folder"]
    assert parse(entry) is None


def test_written_and_read(tmp_path):
    path = tmp_path / "cola.json"
    entries = [parse(saved()), parse(saved(id="f" * 32, state="running"))]
    write(path, True, entries)
    content = json.loads(path.read_text(encoding="utf-8"))
    assert (content["version"], content["paused"]) == (queue_file.VERSION, True)
    # Readable by a person, accents included.
    assert "Vídeos" in path.read_text(encoding="utf-8")
    assert [parse(entry) for entry in read(path)] == entries


def test_nothing_is_written_if_there_was_nothing(tmp_path):
    path = tmp_path / "cola.json"
    write(path, False, [])
    assert not path.exists()


def test_an_empty_queue_replaces_the_last_one(tmp_path):
    path = tmp_path / "cola.json"
    write(path, True, [parse(saved())])
    write(path, False, [])
    assert json.loads(path.read_text(encoding="utf-8")) == {"version": 1, "paused": False, "jobs": []}


def test_writing_never_raises(tmp_path):
    # A folder where the file should be.
    path = tmp_path / "cola.json"
    path.mkdir()
    write(path, False, [parse(saved())])


@pytest.mark.parametrize("content", [
    b"{",
    b"\xff\xfe",
    b"[]",
    json.dumps({"version": 2, "jobs": [saved()]}).encode(),
    json.dumps({"version": 1, "jobs": {"0": saved()}}).encode(),
])  # fmt: skip
def test_what_cannot_be_read_is_an_empty_queue(tmp_path, content):
    path = tmp_path / "cola.json"
    path.write_bytes(content)
    assert read(path) == []


def test_without_file(tmp_path):
    assert read(tmp_path / "cola.json") == []


def test_only_the_entries_that_are_objects(tmp_path):
    path = tmp_path / "cola.json"
    path.write_text(json.dumps({"version": 1, "jobs": [saved(), 3, "x", None]}), encoding="utf-8")
    assert read(path) == [saved()]
