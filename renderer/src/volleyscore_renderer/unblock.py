"""Removes the "downloaded from the Internet" mark Windows puts on the files of a ZIP downloaded from GitHub.

With that mark (the `Zone.Identifier` stream, `ZoneId=3`) .NET refuses to load `Python.Runtime.dll` and the
window never opens. It must run before `pywebview` imports `pythonnet`.
"""

import logging
import os
from pathlib import Path

_log = logging.getLogger(__name__)
_STREAM = ":Zone.Identifier"
# Only what the program needs and runs: whatever else is in the folder keeps its mark.
_PROGRAM_FILES = ("VolleyScore.exe", "ffmpeg.exe", "ffprobe.exe")
_PROGRAM_FOLDER = "_internal"


def unblock(folder: Path | None) -> int:
    """Clears the mark from the files of the program in `folder` and returns how many had it. Never raises."""
    if folder is None:
        return 0
    cleared = 0
    try:
        for path in _program_files(folder):
            try:
                Path(f"{path}{_STREAM}").unlink()
            except FileNotFoundError:
                continue  # no mark
            except OSError as error:
                _log.warning("Could not unblock %s: %s", path, error)
            else:
                cleared += 1
    except Exception:
        _log.exception("Could not unblock the files of %s", folder)
    if cleared:
        _log.info("Unblocked %d files in %s", cleared, folder)
    return cleared


def _program_files(folder: Path):
    for name in _PROGRAM_FILES:
        yield folder / name
    for current, _, names in os.walk(folder / _PROGRAM_FOLDER, onerror=_report):
        for name in names:
            yield Path(current) / name


def _report(error: OSError) -> None:
    _log.warning("Could not read %s: %s", error.filename, error)
