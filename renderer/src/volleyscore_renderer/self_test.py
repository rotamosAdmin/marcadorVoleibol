"""`--self-test ZIP VIDEO FOLDER`: uses the program as a user would, without showing it.

It is how the packaged program is checked, as it has no console and nobody to click on it. It imports the
project, generates its video while the project is edited, and compares it with that of the exported ZIP.
"""

import base64
import hashlib
import json
import logging
import os
import tempfile
import time
from pathlib import Path
from threading import Event, Timer

from .desktop import DesktopWindow
from .preflight import check_inputs
from .render_job import SELF_TEST_PREFIX, RenderJob, render
from .size_limit import HIGH
from .video_job import VideoJobs

OPTION = "--self-test"
_TIMEOUT_SECONDS = 500
_STEP_SECONDS = 60
_log = logging.getLogger(__name__)

# Each one returns whether it could be done. The buttons are found by their `data-testid`, never by their
# text, so rewording one does not break the check.
_IMPORT = """
(() => {
  const input = document.querySelector('input[type=file]');
  if (!input) return false;
  const bytes = Uint8Array.from(atob(%s), (char) => char.charCodeAt(0));
  const files = new DataTransfer();
  files.items.add(new File([bytes], 'proyecto.zip'));
  input.files = files.files;
  input.dispatchEvent(new Event('change'));
  return true;
})()
"""
_CLICK = """
(() => {
  const button = document.querySelector('button[data-testid="' + %s + '"]');
  if (!button || button.disabled) return false;
  button.click();
  return true;
})()
"""
_CHOOSE_QUALITY = """
(() => {
  const radio = document.querySelector('input[name=quality][value=%s]');
  radio?.click();
  return radio?.checked ?? false;
})()
"""
_RENAME = """
(() => {
  const name = document.querySelector('main form input');
  if (!name || !location.hash.endsWith('/partido')) return false;
  name.value = %s;
  name.dispatchEvent(new Event('input'));
  return true;
})()
"""
_NEW_NAME = "Editado después, Peñón"


class _Window(DesktopWindow):
    """With the answers of the user."""

    def __init__(self, data: Path, copy: Path, video: Path, folder: Path):
        super().__init__(data, hidden=True)
        self._copy, self._video, self._folder = copy, video, folder

    def ask_where_to_save(self, name: str) -> str:
        return str(self._copy)

    def ask_video(self, folder: Path | None) -> str:
        return str(self._video)

    def ask_folder(self, folder: Path | None) -> str:
        return str(self._folder)


def self_test(args: list[str]) -> int:
    """Exit code: 0 if everything worked."""
    timer = Timer(_TIMEOUT_SECONDS, _give_up)
    timer.daemon = True
    timer.start()
    try:
        package, video, folder = map(Path, args)
        # Not the prefix of the videos, which the queue deletes when it opens (D2 of the change).
        with tempfile.TemporaryDirectory(prefix=SELF_TEST_PREFIX, ignore_cleanup_errors=True) as temporary:
            _test(package, video, folder, Path(temporary))
        _log.info("Self-test: passed")
        return 0
    except Exception:
        _log.exception("Self-test failed")
        return 1
    finally:
        timer.cancel()


def _test(package: Path, video: Path, folder: Path, temporary: Path) -> None:
    copy, data = temporary / "copia.zip", temporary / "data"
    desktop = _Window(data, copy, video, folder)
    finished = Event()

    def use() -> None:
        try:
            _use(desktop, package, data, copy)
            finished.set()
        except Exception:
            _log.exception("The interface failed: %s", _state(desktop.jobs))
        finally:
            # As the user does: the page is asked first.
            desktop.window.destroy()

    desktop.run(use)
    if not finished.is_set():
        raise RuntimeError("The interface failed")
    result = _result(desktop.jobs)
    if result is None:
        raise RuntimeError("There is no video")
    expected = _from_exported(copy, video, temporary)
    if _digest(result) != _digest(expected):
        raise RuntimeError("The video is not that of the exported project")


def _use(desktop: DesktopWindow, package: Path, data: Path, copy: Path) -> None:
    def run(script: str, *values: str) -> None:
        _until(lambda: desktop.window.evaluate_js(script % tuple(map(json.dumps, values))), script)

    def go(address: str) -> None:
        desktop.window.evaluate_js(f"location.hash = {json.dumps(address)}; true")

    def saved(text: str) -> bool:
        for path in data.rglob("*.json"):
            try:
                if text in path.read_text(encoding="utf-8"):
                    return True
            except OSError:
                # On Windows the app may be replacing the file at this very moment: ask again later.
                continue
        return False

    run(_IMPORT, base64.b64encode(package.read_bytes()).decode())
    projects = data / "projects"
    _until(lambda: list(projects.glob("*.json")), "import")
    project = next(projects.glob("*.json")).stem
    _until(lambda: desktop.window.evaluate_js("location.hash.includes('/proyecto/')"), "open")

    go("#/")
    run(_CLICK, "export-zip")
    _until(copy.exists, "export")

    go(f"#/proyecto/{project}/video")
    run(_CLICK, "choose-video")
    run(_CLICK, "choose-folder")
    run(_CHOOSE_QUALITY, HIGH.name)
    run(_CLICK, "generate-video")
    _until(lambda: _state(desktop.jobs) != "idle", "start")

    go(f"#/proyecto/{project}/partido")
    run(_RENAME, _NEW_NAME)
    _until(lambda: saved(_NEW_NAME), "edit")
    _log.info("Self-test: edited while the video was %s", _state(desktop.jobs))

    go(f"#/proyecto/{project}/video")
    _until(lambda: _state(desktop.jobs) != "running", "generate", _TIMEOUT_SECONDS)
    if _state(desktop.jobs) != "done":
        raise RuntimeError("The video was not generated")
    finished = "document.body.textContent.includes('Vídeo terminado')"
    _until(lambda: desktop.window.evaluate_js(finished), "show")


def _state(jobs: VideoJobs) -> str:
    """Of the video being generated or, if none, of the last one finished; `idle` if there is none."""
    queue = jobs.queue()["jobs"]
    return queue[0]["state"] if queue else "idle"


def _result(jobs: VideoJobs) -> Path | None:
    """The last video, if it was generated."""
    queue = jobs.queue()["jobs"]
    return Path(queue[0]["path"]) if queue and queue[0]["state"] == "done" else None


def _from_exported(copy: Path, video: Path, folder: Path) -> Path:
    package, video_info, tools = check_inputs(copy, video).ready()
    return render(RenderJob(package, video_info, tools, folder, "exportado", HIGH)).file


def _digest(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _until(condition, what: str, seconds: float = _STEP_SECONDS) -> None:
    deadline = time.monotonic() + seconds
    while not condition():
        if time.monotonic() > deadline:
            raise TimeoutError(what[:500])
        time.sleep(0.1)


def _give_up() -> None:
    _log.error("Self-test: too slow")
    logging.shutdown()
    os._exit(3)
