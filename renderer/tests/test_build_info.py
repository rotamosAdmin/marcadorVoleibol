"""The version and the date of the program, which `build.ps1` records when it packages it."""

import json
import re
import sys
from pathlib import Path

import pytest

import volleyscore_renderer
from volleyscore_renderer import app, build_info
from volleyscore_renderer.bridge import Bridge

REPOSITORY = Path(__file__).resolve().parents[2]


def test_reads_the_date_that_the_packaging_wrote(tmp_path):
    (tmp_path / "build-info.json").write_text(json.dumps({"date": "2026-12-09"}), encoding="utf-8")
    assert build_info.read_build_date(tmp_path) == "2026-12-09"


def test_without_a_valid_record_there_is_no_date(tmp_path):
    assert build_info.read_build_date(tmp_path) is None
    for content in ("not json", "[]", "{}", '{"date": ""}', '{"date": 5}'):
        (tmp_path / "build-info.json").write_text(content, encoding="utf-8")
        assert build_info.read_build_date(tmp_path) is None, content


def test_from_the_source_code_it_is_development(monkeypatch):
    monkeypatch.delattr(sys, "frozen", raising=False)
    assert build_info.build_date() is None
    assert build_info.app_info() == {"version": volleyscore_renderer.__version__, "date": None}


def test_packaged_it_reads_the_record_next_to_the_program(tmp_path, monkeypatch):
    (tmp_path / "build-info.json").write_text('{"date": "2026-12-09"}', encoding="utf-8")
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    assert build_info.app_info() == {"version": volleyscore_renderer.__version__, "date": "2026-12-09"}


def test_the_interface_asks_the_bridge(monkeypatch):
    monkeypatch.delattr(sys, "frozen", raising=False)
    info = Bridge(None, None, None, None).app_info()
    assert info == {"version": volleyscore_renderer.__version__, "date": None}


def test_the_log_records_version_and_date(tmp_path, monkeypatch, caplog):
    monkeypatch.setattr(sys, "argv", ["VolleyScore", app.OPTION])
    monkeypatch.setattr(app, "start_log", lambda folder: None)
    monkeypatch.setattr(app, "self_test", lambda args: 0)
    monkeypatch.setattr(app, "build_date", lambda: "2026-12-09")
    caplog.set_level("INFO")
    with pytest.raises(SystemExit):
        app.main()
    assert f"Marcador {volleyscore_renderer.__version__} (2026-12-09)" in caplog.text


def test_the_interface_is_compiled_with_the_same_version():
    # `vite.config.ts` reads it with this same expression.
    code = (REPOSITORY / "renderer/src/volleyscore_renderer/__init__.py").read_text(encoding="utf-8")
    assert re.search(r'__version__ = "([^"]+)"', code)[1] == volleyscore_renderer.__version__
