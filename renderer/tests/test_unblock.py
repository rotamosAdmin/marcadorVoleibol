"""Removing the "downloaded from the Internet" mark so that `Python.Runtime.dll` loads."""

import logging
import os
import sys
from pathlib import Path

from volleyscore_renderer import app, install, unblock

MARK = b"[ZoneTransfer]\r\nZoneId=3\r\n"


def mark(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"data")
    Path(f"{path}:Zone.Identifier").write_bytes(MARK)


def is_marked(path: Path) -> bool:
    return Path(f"{path}:Zone.Identifier").exists()


def test_marked_files_are_cleared_including_subfolders(tmp_path):
    files = [tmp_path / "VolleyScore.exe", tmp_path / "_internal" / "pythonnet" / "Python.Runtime.dll"]
    for file in files:
        mark(file)
    assert unblock.unblock(tmp_path) == 2
    assert not any(is_marked(file) for file in files)
    assert all(file.read_bytes() == b"data" for file in files)


def test_the_executables_of_ffmpeg_are_cleared(tmp_path):
    files = [tmp_path / "ffmpeg.exe", tmp_path / "ffprobe.exe"]
    for file in files:
        mark(file)
    assert unblock.unblock(tmp_path) == 2
    assert not any(is_marked(file) for file in files)


def test_other_files_in_the_folder_keep_their_mark(tmp_path):
    """The ZIP copied straight into Descargas, among other downloaded files."""
    mark(tmp_path / "VolleyScore.exe")
    others = [tmp_path / "factura.pdf", tmp_path / "otro" / "setup.exe", tmp_path / "_internalx" / "a.dll"]
    for file in others:
        mark(file)
    assert unblock.unblock(tmp_path) == 1
    assert all(is_marked(file) for file in others)


def test_unmarked_files_do_not_change(tmp_path):
    file = tmp_path / "_internal" / "a.dll"
    file.parent.mkdir()
    file.write_bytes(b"data")
    assert unblock.unblock(tmp_path) == 0
    assert file.read_bytes() == b"data"
    assert not is_marked(file)


def test_running_it_twice_is_harmless(tmp_path):
    mark(tmp_path / "_internal" / "a.dll")
    assert unblock.unblock(tmp_path) == 1
    assert unblock.unblock(tmp_path) == 0


def test_a_failure_is_logged_and_does_not_raise(tmp_path, monkeypatch, caplog):
    mark(tmp_path / "_internal" / "a.dll")
    mark(tmp_path / "ffmpeg.exe")

    def refuse(path):
        raise PermissionError(13, "Acceso denegado", str(path))

    monkeypatch.setattr(Path, "unlink", refuse)
    with caplog.at_level(logging.WARNING):
        assert unblock.unblock(tmp_path) == 0
    assert "Could not unblock" in caplog.text


def test_a_failure_walking_the_folder_does_not_raise(tmp_path, monkeypatch, caplog):
    def broken(*args, **kwargs):
        raise OSError("sin acceso")

    monkeypatch.setattr(os, "walk", broken)
    with caplog.at_level(logging.ERROR):
        assert unblock.unblock(tmp_path) == 0
    assert "Could not unblock the files" in caplog.text


def test_a_missing_folder_does_not_raise(tmp_path):
    assert unblock.unblock(tmp_path / "no-existe") == 0


def test_no_folder_means_nothing_to_do():
    assert unblock.unblock(None) == 0


def test_only_the_packaged_program_has_a_folder(monkeypatch):
    assert install.program_folder() is None
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "executable", str(Path("C:/Programas/VolleyScore/VolleyScore.exe")))
    assert install.program_folder() == Path("C:/Programas/VolleyScore")


def test_main_unblocks_before_opening_the_window(monkeypatch):
    calls = []
    monkeypatch.setattr(sys, "argv", ["VolleyScore.exe"])
    monkeypatch.setattr(app, "start_log", lambda folder: None)
    monkeypatch.setattr(app, "unblock", lambda folder: calls.append("unblock"))
    monkeypatch.setattr(app, "_desktop", lambda: calls.append("window"))
    app.main()
    assert calls == ["unblock", "window"]
