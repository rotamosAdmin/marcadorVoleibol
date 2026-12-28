"""`cola.json`: what was waiting or running in the queue of videos, to resume it when the program opens again
(C6 of `cola-de-videos`).

Only reads and writes the file and checks each entry: the copies of the projects and the unfinished files are
`video_job.py`'s business.
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

from .image_adjustments import NO_ADJUSTMENTS, ImageAdjustments, parse_adjustments
from .size_limit import QUALITIES, parse_limit
from .windows_files import write_safely

if TYPE_CHECKING:
    from .project_package import ProjectPackage
    from .render_job import RenderJob
    from .size_limit import Quality, SizeLimit

_log = logging.getLogger(__name__)
FILE_NAME = "cola.json"
VERSION = 1
# The states of the jobs that are kept: the finished ones are not.
WAITING, RUNNING = "waiting", "running"
ACTIVE = (WAITING, RUNNING)
_ID = re.compile(r"[0-9a-f]{32}")


@dataclass(frozen=True)
class Order:
    """What was chosen when it was queued: enough to generate it after the program opens again."""

    # `None` if its copy could not be read again.
    project: ProjectPackage | None
    project_name: str
    video: Path
    folder: Path
    # Of the file, without extension.
    name: str
    quality: Quality
    size_limit: SizeLimit | None
    short_side: int | None
    image: ImageAdjustments = NO_ADJUSTMENTS

    @staticmethod
    def of(job: RenderJob) -> Order:
        return Order(
            job.package, job.package.name, job.video.path, job.folder, job.name, job.quality, job.size_limit,
            job.short_side, job.image,
        )  # fmt: skip


@dataclass(frozen=True)
class Entry:
    """A job read from the file. Its `order` has no `project` yet: it is in its copy, `<id>.zip`."""

    id: str
    project_id: str
    state: str
    order: Order
    # Size and modification time of the video when it was queued.
    video_stamp: tuple[int, int]
    # The unfinished result it was writing, as saved: anyone could have edited it.
    partial: str | None

    def saved(self) -> dict:
        order, limit = self.order, self.order.size_limit
        return {
            "id": self.id,
            "state": self.state,
            "projectId": self.project_id,
            "projectName": order.project_name,
            "video": str(order.video),
            "videoSize": self.video_stamp[0],
            "videoModified": self.video_stamp[1],
            "folder": str(order.folder),
            "name": order.name,
            "quality": order.quality.name,
            "maxBytes": limit.max_bytes if limit else None,
            "mode": "slow" if limit and limit.slow else "fast",
            "shortSide": order.short_side,
            "partial": self.partial,
            # Optional, as a queue saved before they existed does not have it (D7 of `ajustes-de-imagen`).
            **({"image": order.image.details()} if order.image else {}),
        }


def write(path: Path, paused: bool, entries: list[Entry]) -> None:
    """Those running or waiting, in order. Nothing if there are none and there was no file. Never raises: the
    queue goes on without it."""
    content = {"version": VERSION, "paused": paused, "jobs": [entry.saved() for entry in entries]}
    try:
        if entries or path.exists():
            write_safely(path, json.dumps(content, ensure_ascii=False, indent=1).encode("utf-8"))
    except OSError:
        _log.exception("Could not save %s", path)


def read(path: Path) -> list[dict]:
    """The saved jobs, in order, still to be checked with `parse`; none if the file is not there, is damaged
    or is of another version."""
    try:
        content = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return []
    except (OSError, UnicodeError, ValueError):
        _log.exception("Could not read %s; the queue starts empty", path)
        return []
    if not isinstance(content, dict) or content.get("version") != VERSION:
        _log.warning("%s is of another version; the queue starts empty", path)
        return []
    jobs = content.get("jobs")
    return [entry for entry in jobs if isinstance(entry, dict)] if isinstance(jobs, list) else []


def parse(entry: dict) -> Entry | None:
    """`None` if `entry` is not valid."""
    try:
        job_id = entry["id"]
        if not isinstance(job_id, str) or not _ID.fullmatch(job_id):
            raise ValueError("Invalid identifier")
        quality = next(item for item in QUALITIES if item.name == entry["quality"])
        limit = parse_limit(entry["maxBytes"], entry["mode"])
        stamp = (entry["videoSize"], entry["videoModified"])
        if not all(isinstance(value, int) and not isinstance(value, bool) for value in stamp):
            raise ValueError("Invalid video stamp")
        short_side = entry["shortSide"]
        if short_side is not None and (not isinstance(short_side, int) or limit is None):
            raise ValueError("Invalid short side")
        texts = [entry[key] for key in ("projectId", "projectName", "video", "folder", "name")]
        if not all(isinstance(text, str) for text in texts) or entry["state"] not in ACTIVE:
            raise ValueError("Invalid entry")
        project_id, project_name, video, folder, name = texts
        partial = entry.get("partial")
        image = parse_adjustments(entry.get("image"))
    except (KeyError, StopIteration, TypeError, ValueError):
        _log.warning("Ignoring a saved video that is not valid: %r", entry)
        return None
    order = Order(None, project_name, Path(video), Path(folder), name, quality, limit, short_side, image)
    return Entry(
        job_id, project_id, entry["state"], order, stamp, partial if isinstance(partial, str) else None
    )
