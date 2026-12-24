"""Where the program is: from the source code and packaged with PyInstaller."""

import sys
from pathlib import Path

from volleyscore_renderer import install


def test_from_the_source_code_there_is_no_program_folder(monkeypatch):
    monkeypatch.delattr(sys, "frozen", raising=False)
    assert install.program_folder() is None
    assert install.bundled("interface") is None


def test_packaged_the_program_folder_is_that_of_the_executable(monkeypatch):
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "executable", str(Path("C:/Programas/VolleyScore/VolleyScore.exe")))
    assert install.program_folder() == Path("C:/Programas/VolleyScore")


def test_packaged_the_data_is_where_pyinstaller_unpacks_it(monkeypatch, tmp_path):
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path), raising=False)
    assert install.bundled("interface") == tmp_path / "interface"
    assert install.bundled(".").resolve() == tmp_path.resolve()


def test_only_install_knows_about_pyinstaller():
    source = Path(__file__).resolve().parents[1] / "src" / "volleyscore_renderer"
    for path in source.glob("*.py"):
        if path.name != "install.py":
            text = path.read_text(encoding="utf-8")
            assert "_MEIPASS" not in text and '"frozen"' not in text, path.name
