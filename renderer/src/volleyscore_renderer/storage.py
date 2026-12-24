"""Projects and preferences on the disk (G4). Their content belongs to the interface, which validates it."""

import json
import logging
import re
from pathlib import Path
from threading import Lock

from .windows_files import is_reserved_name, write_safely

_log = logging.getLogger(__name__)
_MAX_PROJECT = 100 * 1024 * 1024
_MAX_SETTINGS = 1024 * 1024


class Storage:
    def __init__(self, folder: Path):
        self._projects = folder / "projects"
        self._settings = folder / "settings.json"
        self._lock = Lock()

    def list_projects(self) -> list[dict[str, str | None]]:
        """`id` and `content` of each one; `None` if it cannot be read."""
        with self._lock:
            found = []
            for path in sorted(self._projects.glob("*.json")):
                if not _is_id(path.stem):
                    continue
                try:
                    content = path.read_text(encoding="utf-8")
                except (OSError, UnicodeError):
                    _log.exception("Could not read %s", path)
                    content = None
                found.append({"id": path.stem, "content": content})
            return found

    def read_project(self, project_id: str) -> str | None:
        """`None` if it does not exist."""
        with self._lock:
            path = self._existing(project_id)
            return path.read_text(encoding="utf-8") if path else None

    def save_project(self, project_id: str, content: str) -> None:
        _check_json(content, _MAX_PROJECT)
        with self._lock:
            path = self._path(project_id)
            if path.exists() and self._existing(project_id) is None:
                # Windows would write over another project.
                raise ValueError("Another project has the same identifier in a different case")
            write_safely(path, content.encode("utf-8"))

    def delete_project(self, project_id: str) -> None:
        with self._lock:
            path = self._existing(project_id)
            if path:
                path.unlink()

    def read_settings(self) -> str | None:
        with self._lock:
            try:
                return self._settings.read_text(encoding="utf-8")
            except FileNotFoundError:
                return None
            except (OSError, UnicodeError):
                _log.exception("Could not read the settings")
                return None

    def save_settings(self, content: str) -> None:
        _check_json(content, _MAX_SETTINGS)
        with self._lock:
            write_safely(self._settings, content.encode("utf-8"))

    def _path(self, project_id: str) -> Path:
        if not _is_id(project_id):
            raise ValueError("Invalid project identifier")
        return self._projects / f"{project_id}.json"

    def _existing(self, project_id: str) -> Path | None:
        """Only with that very name: for Windows, upper and lower case are the same."""
        path = self._path(project_id)
        if not path.exists():
            return None
        names = (other.name for other in self._projects.iterdir())
        return path if path.name in names else None


def _is_id(value: object) -> bool:
    """The identifiers that the interface accepts, except the names that Windows reserves for devices."""
    return (
        isinstance(value, str)
        and re.fullmatch(r"[\w-]{1,64}", value, re.ASCII) is not None
        and not is_reserved_name(value)
    )


def _check_json(content: object, max_length: int) -> None:
    if not isinstance(content, str) or len(content) > max_length:
        raise ValueError("Invalid content")
    if not isinstance(json.loads(content), dict):
        raise ValueError("Not a JSON object")
