"""What Windows asks of the files: an antivirus may hold one for a moment, and some names are devices."""

import logging
import os
import re
import time
from collections.abc import Callable
from pathlib import Path

_log = logging.getLogger(__name__)
# Windows takes them as devices, even with an extension or trailing spaces.
_MAX_NAME = 100
_RESERVED = re.compile(r"(CON|PRN|AUX|NUL|(COM|LPT)[1-9¹²³]) *(\.|$)", re.IGNORECASE)
# An antivirus may be reading the file for a moment.
_REPLACE_ATTEMPTS = 5
_REPLACE_WAIT_SECONDS = 0.1


def retry_on_permission[T](operation: Callable[[], T], attempts: int, delay: float) -> T:
    """Runs `operation`, trying again after `delay` seconds while it is denied; the last denial is raised."""
    for _ in range(attempts - 1):
        try:
            return operation()
        except PermissionError:
            time.sleep(delay)
    return operation()


def is_reserved_name(name: str) -> bool:
    """Whether Windows would take `name` (with or without extension) for a device."""
    return _RESERVED.match(name) is not None


def write_safely(path: Path, content: bytes) -> None:
    """If it fails halfway, what was there is kept."""
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_name(f"{path.name}.partial")
    try:
        with partial.open("wb") as file:
            file.write(content)
            file.flush()
            os.fsync(file.fileno())
        retry_on_permission(lambda: partial.replace(path), _REPLACE_ATTEMPTS, _REPLACE_WAIT_SECONDS)
    except BaseException:
        try:
            partial.unlink(missing_ok=True)
        except OSError:
            _log.warning("Could not delete %s", partial)
        raise


def output_name(chosen: str | None, match: str) -> str:
    """Without extension: the chosen name or, if it has nothing usable, that of the match (N3)."""
    name = _file_name(chosen or "") or _file_name(match) or "partido"
    return f"_{name}" if is_reserved_name(name) else name


def _file_name(text: str) -> str:
    """Without what Windows does not accept in a file name."""
    name = " ".join(re.sub(r'[<>:"/\\|?*\x00-\x1f]+', " ", text).split()).rstrip(" .")
    if name.lower().endswith(".mp4"):
        name = name[: -len(".mp4")]
    return name.strip(" .")[:_MAX_NAME].strip(" .")
