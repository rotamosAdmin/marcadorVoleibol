import errno
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import pytest

from volleyscore_renderer.storage import Storage
from volleyscore_renderer.windows_files import write_safely

ID = "3f2a-b_1"
SRC = Path(__file__).resolve().parents[1] / "src"
KILLED = """
import os, sys, time
from pathlib import Path
from volleyscore_renderer.windows_files import write_safely

def stop(descriptor):
    print("writing", flush=True)
    time.sleep(60)

os.fsync = stop
write_safely(Path(sys.argv[1]), b"half")
"""


@pytest.fixture
def storage(tmp_path):
    return Storage(tmp_path / "VolleyScore Peñón")


@pytest.fixture
def projects(tmp_path):
    return tmp_path / "VolleyScore Peñón" / "projects"


def content(name="Peñón 🏐"):
    return json.dumps({"name": name}, ensure_ascii=False)


def test_round_trip(storage, projects, tmp_path):
    assert storage.list_projects() == [] and storage.read_project(ID) is None
    storage.save_project(ID, content())
    assert [path.name for path in projects.iterdir()] == [f"{ID}.json"]
    again = Storage(tmp_path / "VolleyScore Peñón")
    assert again.read_project(ID) == content()
    assert again.list_projects() == [{"id": ID, "content": content()}]
    storage.save_project(ID, content("Otro"))
    assert storage.read_project(ID) == content("Otro")
    storage.delete_project(ID)
    storage.delete_project(ID)
    assert storage.list_projects() == []


@pytest.mark.parametrize("bad", [
    "", "..", "../x", "..\\x", "a/b", "C:\\x", "x.json", "x:y", "ñ", "a b", "x\n", "x\0", "a" * 65, "nul",
    "CON", "com1", None, 3, ["a"],
])  # fmt: skip
def test_malicious_identifier(storage, tmp_path, bad):
    with pytest.raises(ValueError):
        storage.save_project(bad, "{}")
    with pytest.raises(ValueError):
        storage.read_project(bad)
    with pytest.raises(ValueError):
        storage.delete_project(bad)
    assert list(tmp_path.rglob("*.json")) == []


def test_identifiers_that_only_differ_in_case(storage):
    storage.save_project("abc", content("Uno"))
    with pytest.raises(ValueError):
        storage.save_project("ABC", content("Dos"))
    assert storage.read_project("ABC") is None
    storage.delete_project("ABC")
    assert storage.read_project("abc") == content("Uno")


@pytest.mark.parametrize("bad", ["", "{", "[]", "null", None, {"a": 1}])
def test_invalid_content(storage, bad):
    storage.save_project(ID, content())
    for action in (lambda: storage.save_project(ID, bad), lambda: storage.save_settings(bad)):
        with pytest.raises(ValueError):
            action()
    assert storage.read_project(ID) == content()


def test_unreadable_file(storage, projects):
    storage.save_project(ID, content())
    (projects / "roto.json").write_bytes(b"\xff\xfe\x00")
    (projects / "otra cosa.json").write_text("{}")
    assert storage.list_projects() == [{"id": ID, "content": content()}, {"id": "roto", "content": None}]
    assert (projects / "roto.json").exists()


def test_full_disk(storage, projects, monkeypatch):
    storage.save_project(ID, content())

    def full(descriptor):
        raise OSError(errno.ENOSPC, "No space left on device")

    monkeypatch.setattr(os, "fsync", full)
    with pytest.raises(OSError, match="No space"):
        storage.save_project(ID, content("Otro"))
    assert storage.read_project(ID) == content()
    assert [path.name for path in projects.iterdir()] == [f"{ID}.json"]


def test_program_killed_while_writing(storage, projects):
    storage.save_project(ID, content())
    process = subprocess.Popen(
        [sys.executable, "-c", KILLED, str(projects / f"{ID}.json")],
        stdout=subprocess.PIPE,
        env=os.environ | {"PYTHONPATH": str(SRC)},
    )
    assert process.stdout.readline().strip() == b"writing"
    # Not just the launcher of the virtual environment.
    subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], check=True, capture_output=True)
    process.wait()
    process.stdout.close()
    assert len(list(projects.iterdir())) == 2
    assert storage.list_projects() == [{"id": ID, "content": content()}]
    storage.save_project(ID, content("Otro"))
    assert [path.name for path in projects.iterdir()] == [f"{ID}.json"]


@pytest.mark.parametrize("failures, works", [(2, True), (99, False)])
def test_file_in_use_by_another_program(tmp_path, monkeypatch, failures, works):
    path = tmp_path / "x.json"
    path.write_bytes(b"old")
    replace, calls = Path.replace, []

    def busy(self, target):
        calls.append(target)
        if len(calls) <= failures:
            raise PermissionError
        return replace(self, target)

    monkeypatch.setattr(Path, "replace", busy)
    monkeypatch.setattr(time, "sleep", lambda seconds: None)
    if works:
        write_safely(path, b"new")
    else:
        with pytest.raises(PermissionError):
            write_safely(path, b"new")
    assert path.read_bytes() == (b"new" if works else b"old")
    assert list(tmp_path.iterdir()) == [path]


def test_settings(storage, projects):
    assert storage.read_settings() is None
    storage.save_settings('{"shortcuts": {}}')
    assert storage.read_settings() == '{"shortcuts": {}}'
    assert storage.list_projects() == []
    (projects.parent / "settings.json").write_bytes(b"\xff")
    assert storage.read_settings() is None
