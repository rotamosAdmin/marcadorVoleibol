"""What the interface can ask Python for (G3). Its counterpart is `web/src/services/desktop.ts`.

Each public method can be called from JavaScript, in a thread of its own; an exception rejects its promise.
"""

import base64
import os
from collections.abc import Callable
from pathlib import Path
from typing import Protocol

from .build_info import app_info
from .image_adjustments import parse_adjustments
from .preflight import check_limit, check_video, suggest_adjustments, video_frame
from .preview_job import PreviewJobs
from .storage import Storage
from .video_job import VideoJobs
from .windows_files import write_safely


class Host(Protocol):
    """The window. What is asked to the user is `None` if they cancel; `folder` is where to start."""

    def ask_where_to_save(self, name: str) -> str | None: ...
    def ask_video(self, folder: Path | None) -> str | None: ...
    def ask_folder(self, folder: Path | None) -> str | None: ...
    def play(self, video: Path) -> str: ...
    def page_is_ready(self) -> None: ...
    def close(self) -> None: ...


class Bridge:
    # pywebview would look for functions inside anything public.
    def __init__(
        self,
        storage: Storage,
        jobs: VideoJobs,
        previews: PreviewJobs,
        host: Host,
        open_path: Callable[[Path], object] = os.startfile,
    ):
        self._storage = storage
        self._jobs = jobs
        self._previews = previews
        self._host = host
        self._open_path = open_path

    # --- Program ---

    def app_info(self):
        """`{version, date}`; `date` is `None` unless it is the packaged program."""
        return app_info()

    # --- Projects ---

    def list_projects(self):
        return self._storage.list_projects()

    def read_project(self, project_id):
        return self._storage.read_project(project_id)

    def save_project(self, project_id, content):
        self._storage.save_project(project_id, content)

    def delete_project(self, project_id):
        self._storage.delete_project(project_id)

    def read_settings(self):
        return self._storage.read_settings()

    def save_settings(self, content):
        self._storage.save_settings(content)

    def save_file(self, name, content):
        """A ZIP, a PDF or a picture. `content` in base64. Returns the path, or `None` if the user cancels."""
        data = base64.b64decode(content, validate=True)
        chosen = self._host.ask_where_to_save(Path(name).name)
        if not chosen:
            return None
        write_safely(Path(chosen), data)
        return chosen

    # --- Video ---

    def choose_video(self, current):
        """`current`: the path chosen before, or `None`. Returns the new one, or `None` if cancelled."""
        return self._host.ask_video(_path(current).parent if current else None)

    def choose_folder(self, current):
        return self._host.ask_folder(_path(current) if current else None)

    def play_video(self, path):
        """The address from which the window can play it, or `None` if it is not there."""
        video = _path(path)
        return self._host.play(video) if video.is_file() else None

    def check_video(self, path):
        return check_video(_path(path))

    def estimate_limit(self, video, max_bytes, mode, intro_ms=0, closing_ms=0):
        """How much a size limit will show, how much it will weigh and what smaller size is proposed."""
        return check_limit(_path(video), max_bytes, mode, intro_ms, closing_ms)

    def video_frame(self, video, ms):
        """`{errors, frame}`: the recording at `ms`, `{image, matrix}`, without adjustments (D4 of
        `ajustes-de-imagen`). `image` is a JPEG in base64."""
        return video_frame(_path(video), ms)

    def suggest_adjustments(self, video):
        """`{errors, adjustments}`: those proposed for the recording as it is, all at 0 if it needs none."""
        return suggest_adjustments(_path(video))

    def prepare_video(
        self,
        project_id,
        content,
        video,
        folder,
        quality,
        name,
        max_bytes=None,
        mode="fast",
        short_side=None,
        image=None,
    ):
        """`content`: the ZIP of the project, in base64. `name`: of the result, or `None`. `max_bytes`: the
        size limit, or `None`; `short_side`: the smaller size accepted, or `None`; `image`: the adjustments
        of the recording, from -100 to 100, or `None`. A preview being generated is stopped."""
        if not isinstance(project_id, str):
            raise ValueError("Invalid project identifier")
        if name is not None and not isinstance(name, str):
            raise ValueError("Invalid name")
        _check_short_side(short_side)
        package = base64.b64decode(content, validate=True)
        self._previews.stop()
        return self._jobs.prepare(
            project_id,
            package,
            _path(video),
            _path(folder),
            quality,
            name,
            max_bytes,
            mode,
            short_side,
            parse_adjustments(image),
        )

    # --- Preview (D6 of `ajustes-de-imagen`) ---

    def start_preview(
        self, content, video, ms, quality, max_bytes=None, mode="fast", short_side=None, image=None
    ):
        """30 seconds from `ms`, outside the queue; the others, as in `prepare_video`. Returns its id. Only
        the last one asked for exists: the page has to let go of the previous one before."""
        _check_short_side(short_side)
        package = base64.b64decode(content, validate=True)
        return self._previews.start(
            package, _path(video), ms, quality, max_bytes, mode, short_side, parse_adjustments(image)
        )

    def preview_status(self, preview_id):
        """`{state, phase, fraction, remainingSeconds, startMs, url, error}`; `state` is "running", "done",
        with the `url` to play it, "failed" or "cancelled". `None` if it is no longer there."""
        return self._previews.status(_text(preview_id))

    def cancel_preview(self, preview_id):
        """Stops it or, if it is ready, deletes it. `False` if it is no longer there."""
        return self._previews.cancel(_text(preview_id))

    # --- Queue of videos (C8) ---

    def enqueue_video(self, prepared_id):
        """At the end of the queue. Returns its position: 1 if it starts now."""
        return self._jobs.enqueue(_text(prepared_id))

    def video_queue(self):
        """`{paused, jobs}`: the one running and those waiting, in order, then those finished."""
        return self._jobs.queue()

    def cancel_video(self, job_id):
        """Only the one running. `False` if that one is not running."""
        return self._jobs.cancel(_text(job_id))

    def move_video(self, job_id, offset):
        """One place up (-1) or down (+1) among those waiting. `False` if it cannot be moved."""
        if offset not in (-1, 1) or isinstance(offset, bool):
            raise ValueError("Invalid offset")
        return self._jobs.move(_text(job_id), offset)

    def move_video_to(self, job_id, place):
        """To the final `place` among those waiting (0 is the first). `False` if it cannot be moved."""
        if isinstance(place, bool) or not isinstance(place, int) or place < 0:
            raise ValueError("Invalid place")
        return self._jobs.move_to(_text(job_id), place)

    def remove_video(self, job_id):
        """One waiting or finished. `False` if it is running or no longer there."""
        return self._jobs.remove(_text(job_id))

    def resume_videos(self):
        self._jobs.resume()

    def open_video_folder(self, job_id):
        folder = self._jobs.folder_of(_text(job_id))
        if folder is None:
            raise ValueError("Not a finished job")
        self._open_path(folder)

    # --- Window ---

    def page_ready(self):
        """From now on, the page decides whether the window can be closed."""
        self._host.page_is_ready()

    def close_window(self):
        self._host.close()


def _check_short_side(value: object) -> None:
    if value is not None and (isinstance(value, bool) or not isinstance(value, int)):
        raise ValueError("Invalid short side")


def _text(value: object) -> str:
    if not isinstance(value, str):
        raise ValueError("Invalid identifier")
    return value


def _path(value: object) -> Path:
    if not isinstance(value, str) or "\0" in value or not Path(value).is_absolute():
        raise ValueError("Invalid path")
    return Path(value)
