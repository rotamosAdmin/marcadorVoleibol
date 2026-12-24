import re
from pathlib import Path

from volleyscore_renderer import self_test as module
from volleyscore_renderer.self_test import self_test

# The rest is checked with the packaged program, which has the interface: see smoke-test.ps1.


def test_fails_without_a_dialog_if_it_cannot_start(tmp_path):
    missing = str(tmp_path / "missing.zip")

    assert self_test([missing]) == 1


def test_the_buttons_it_clicks_exist_in_the_studio_by_their_test_id():
    """The contract with `web/src`: if a `data-testid` is renamed or removed, the packaged program fails."""
    used = set(re.findall(r'run\(_CLICK, "([a-z-]+)"\)', Path(module.__file__).read_text(encoding="utf-8")))
    views = (Path(__file__).parents[2] / "web/src/app").glob("*.ts")
    studio = "\n".join(p.read_text(encoding="utf-8") for p in views)
    declared = set(re.findall(r"dataset\.testid = '([a-z-]+)'", studio))

    assert used == {"export-zip", "choose-video", "choose-folder", "generate-video"}
    assert used <= declared
