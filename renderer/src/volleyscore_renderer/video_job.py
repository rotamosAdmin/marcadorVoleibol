"""Generates the videos of the projects in another thread, one after another, in a queue (G5, G6, C1).

First `prepare`, which says what the user has to know; then `enqueue`. The queue is kept in `cola.json`, so
that what was waiting when the program closed can be resumed when it opens again (C6).
"""

import json
import logging
import re
import shutil
import tempfile
from collections.abc import Callable
from dataclasses import dataclass, field
from functools import partial
from itertools import count
from pathlib import Path
from threading import Event, Lock, Thread
from uuid import uuid4

from . import keep_awake
from .errors import JobCancelled, RendererError
from .preflight import check_inputs
from .project_package import ProjectPackage, read_package
from .render_job import (
    CHECKING,
    GENERATING,
    TEMPORARY_PREFIX,
    Progress,
    RenderJob,
    RenderResult,
    no_space,
    render,
    space_shortage,
    space_warning,
)
from .size_limit import (
    QUALITIES,
    LimitEstimate,
    Option,
    Quality,
    SizeLimit,
    estimate_limit,
    format_size,
    smaller_short_sides,
)
from .storage import write_safely
from .video_info import VideoInfo, original_bytes

_log = logging.getLogger(__name__)
_UNEXPECTED = "Se ha producido un error inesperado."
_NO_COPY = "No se ha podido guardar una copia del proyecto para generar el vídeo."
_VIDEO_MISSING = "No se encuentra el vídeo del partido."
_VIDEO_CHANGED = "El vídeo ha cambiado desde que se puso en cola."
_FOLDER_MISSING = "No se encuentra la carpeta de destino."
_NO_SAVED_COPY = "No se ha podido recuperar la copia del proyecto."
_SAVED = "cola.json"
_SAVED_VERSION = 1
SAME_PROJECT = "Ya hay un vídeo de este proyecto en cola."
_MAX_NAME = 100
# The oldest ones are forgotten (C1).
MAX_FINISHED = 20
# Windows takes them as devices, even with an extension.
_RESERVED = re.compile(r"(CON|PRN|AUX|NUL|(COM|LPT)[1-9¹²³]) *(\.|$)", re.IGNORECASE)
MODES = ("fast", "slow")
WAITING, RUNNING, DONE, FAILED, CANCELLED = "waiting", "running", "done", "failed", "cancelled"
_ACTIVE = (WAITING, RUNNING)
_FINISHED = (DONE, FAILED, CANCELLED)

# `on_partial` receives the unfinished file as soon as it exists, to delete it after a power cut (C6).
Render = Callable[..., RenderResult]


@dataclass(frozen=True)
class _Order:
    """What was chosen when it was queued: enough to generate it after the program opens again (C6)."""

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

    @staticmethod
    def of(job: RenderJob) -> "_Order":
        return _Order(
            job.package, job.package.name, job.video.path, job.folder, job.name, job.quality, job.size_limit,
            job.short_side,
        )  # fmt: skip


@dataclass(eq=False)
class _Job:
    id: str
    project_id: str
    order: _Order
    # The copy of the project, in the queue folder (C2).
    package: Path
    # Size and modification time of the video when it was queued (C3).
    video_stamp: tuple[int, int]
    # Once the video has been read: after opening the program again, only when its turn comes (C6).
    job: RenderJob | None = None
    state: str = WAITING
    cancel: Event = field(default_factory=Event)
    progress: Progress | None = None
    file: Path | None = None
    notices: tuple[str, ...] = ()
    error: str | None = None
    # In which order they finished.
    ended: int = 0
    # The unfinished result, while it is running.
    partial: Path | None = None

    def details(self, position: int | None) -> dict:
        limit = self.order.size_limit
        progress = self.progress
        return {
            "id": self.id,
            "state": self.state,
            # From 1, among the ones running or waiting, in the order they will be generated.
            "position": position,
            "projectId": self.project_id,
            "projectName": self.order.project_name,
            # Of the file; once done, the one it was saved with.
            "name": self.file.name if self.file else f"{self.order.name}.mp4",
            "limit": {"maxBytes": limit.max_bytes, "mode": "slow" if limit.slow else "fast"}
            if limit
            else None,
            "cancelling": self.state == RUNNING and self.cancel.is_set(),
            "phase": progress.phase if progress else None,
            "fraction": progress.fraction if progress else None,
            "remainingSeconds": progress.remaining_seconds if progress else None,
            "path": str(self.file) if self.file else None,
            "notices": list(self.notices),
            "error": self.error,
        }

    def saved(self) -> dict:
        """What `cola.json` keeps of it: not the project, which is in its copy."""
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
            "partial": str(self.partial) if self.partial else None,
        }

    def left(self) -> float:
        """The share of its result still to be written, if it is running."""
        progress = self.progress
        if progress and progress.phase == GENERATING and progress.fraction is not None:
            return 1 - progress.fraction
        return 0.0 if progress and progress.phase == CHECKING else 1.0


class VideoJobs:
    """`folder` is where the copies of the projects are kept, `cola` in the data folder (C2)."""

    def __init__(self, folder: Path, render: Render = render):
        self._folder = folder
        self._render = render
        self._lock = Lock()
        # Taken before `_lock`, never after: the file is written in the order the changes happen.
        self._save_lock = Lock()
        self._jobs: list[_Job] = []
        self._prepared: _Job | None = None
        self._thread: Thread | None = None
        # Whether `_thread` still takes jobs.
        self._working = False
        self._paused = False
        self._closed = False
        self._ended = count(1)
        self._restore()

    def prepare(
        self,
        project_id: str,
        package: bytes,
        video: Path,
        folder: Path,
        quality: str,
        name: str | None = None,
        max_bytes: int | None = None,
        mode: str = "fast",
        short_side: int | None = None,
    ) -> dict:
        """`package` is the ZIP of the project, as exported: from now on, the project can change.
        `name` is the one chosen for the result, or `None` for that of the match. `max_bytes`, the size limit,
        if any, with its `mode`; `short_side`, the smaller size proposed for it, if the user accepts it.

        Returns an `id` for `enqueue`, or `None` if there are `errors`; with a size limit, also what will
        happen with it, as `estimate_limit`, in `limit`. Only the last one prepared can be queued.
        """
        chosen = next((item for item in QUALITIES if item.name == quality), None)
        if chosen is None:
            raise ValueError("Unknown quality")
        limit = _size_limit(max_bytes, mode)
        if short_side is not None and limit is None:
            raise ValueError("A smaller size needs a size limit")
        if self._closed:
            raise RuntimeError("The queue is closed")
        job_id = uuid4().hex
        copy = self._folder / f"{job_id}.zip"
        try:
            write_safely(copy, package)
        except OSError:
            _log.exception("Could not save %s", copy)
            self._replace_prepared(None)
            return {"id": None, "errors": [_NO_COPY], "warnings": []} | ({"limit": None} if limit else {})
        try:
            return self._prepare(job_id, copy, project_id, video, folder, chosen, name, limit, short_side)
        except BaseException:
            _delete(copy)
            raise

    def _prepare(
        self,
        job_id: str,
        copy: Path,
        project_id: str,
        video: Path,
        folder: Path,
        chosen: Quality,
        name: str | None,
        limit: SizeLimit | None,
        short_side: int | None,
    ) -> dict:
        checks = check_inputs(copy, video)
        errors, warnings = list(checks.errors), list(checks.warnings)
        prepared = estimate = None
        if not folder.is_dir():
            errors.append("No se encuentra la carpeta de destino. Elige otra.")
        if limit and checks.video and checks.package:
            if short_side is not None and short_side not in smaller_short_sides(checks.video):
                raise ValueError("Not a size that can be proposed for this video")
            estimate = estimate_limit(
                checks.video,
                limit.max_bytes,
                checks.package.intro.duration_ms,
                short_side,
                checks.package.closing_ms,
                original_bytes=original_bytes(checks.video),
            )
            if not estimate.fits:
                errors.append(too_small(estimate))
        if not errors:
            try:
                stat = video.stat()
            except OSError:
                errors.append(_VIDEO_MISSING)
        if not errors:
            job = RenderJob(
                package=checks.package,
                video=checks.video,
                tools=checks.tools,
                folder=folder,
                name=output_name(name, checks.package.name),
                quality=chosen,
                size_limit=limit,
                short_side=short_side,
            )
            stamp = (stat.st_size, stat.st_mtime_ns)
            prepared = _Job(job_id, project_id, _Order.of(job), copy, stamp, job)
            warnings += self._queue_warnings(prepared)
        for error in errors:
            _log.warning("%s (video: %s, folder: %s)", error, video, folder)
        self._replace_prepared(prepared)
        if prepared is None:
            _delete(copy)
        result = {"id": prepared.id if prepared else None, "errors": errors, "warnings": warnings}
        if limit:
            result["limit"] = _limit_details(estimate) if estimate else None
        return result

    def _queue_warnings(self, prepared: _Job) -> list[str]:
        """The space with the others in the queue (C5), and whether this project is already in it."""
        with self._lock:
            active = [job for job in self._jobs if job.state in _ACTIVE]
            # Those resumed after opening again, until their turn, have no video read: they do not count.
            waiting = [job.job for job in active if job.state == WAITING and job.job]
            running = next(
                ((job.job, job.left()) for job in active if job.state == RUNNING and job.job), None
            )
        warnings = []
        if space := space_warning(prepared.job, waiting, running):
            warnings.append(space)
        if any(job.project_id == prepared.project_id for job in active):
            warnings.append(SAME_PROJECT)
        return warnings

    def _replace_prepared(self, prepared: _Job | None) -> None:
        """The previous one can no longer be queued, so its copy goes."""
        with self._lock:
            previous, self._prepared = self._prepared, prepared
        if previous:
            _delete(previous.package)

    def enqueue(self, prepared_id: str) -> int:
        """At the end of the queue. Returns its position: 1 if it starts now."""
        with self._lock:
            if self._closed:
                raise RuntimeError("The queue is closed")
            prepared = self._prepared
            if prepared is None or prepared.id != prepared_id:
                raise ValueError("Not the last prepared job")
            self._prepared = None
            self._jobs.append(prepared)
            position = self._positions()[prepared.id]
            self._wake()
        self._save()
        _log.info("Queued %s in position %s (paused: %s)", prepared.order.name, position, self._paused)
        return position

    def queue(self) -> dict:
        """`paused` and the `jobs`: the one running and those waiting, in order, and then those finished, the
        last one first."""
        with self._lock:
            positions = self._positions()
            active = [job for job in self._jobs if job.state in _ACTIVE]
            finished = sorted(
                (job for job in self._jobs if job.state in _FINISHED), key=lambda job: -job.ended
            )
            jobs = [job.details(positions.get(job.id)) for job in (*active, *finished)]
            return {"paused": self._paused, "jobs": jobs}

    def cancel(self, job_id: str) -> bool:
        """Only the one running. `False` if it is not running."""
        with self._lock:
            job = self._running()
            if job is None or job_id != job.id:
                return False
            job.cancel.set()
            return True

    def move(self, job_id: str, offset: int) -> bool:
        """One place up (-1) or down (+1) among those waiting. `False` if it is not waiting, maybe because it
        has just started, or there is nowhere to go."""
        if offset not in (-1, 1):
            raise ValueError("Invalid offset")
        return self._reorder(job_id, lambda place: place + offset, clamp=False)

    def move_to(self, job_id: str, place: int) -> bool:
        """To the final `place` among those waiting (0 is the first), in one step under the lock with which
        the thread takes the next one; a `place` past the end is the last. `False` if it is not waiting,
        maybe because it has just started."""
        if isinstance(place, bool) or not isinstance(place, int) or place < 0:
            raise ValueError("Invalid place")
        return self._reorder(job_id, lambda _: place, clamp=True)

    def _reorder(self, job_id: str, target: Callable[[int], int], *, clamp: bool) -> bool:
        with self._lock:
            waiting = [index for index, job in enumerate(self._jobs) if job.state == WAITING]
            place = next(
                (place for place, index in enumerate(waiting) if self._jobs[index].id == job_id), None
            )
            if place is None:
                return False
            final = target(place)
            if clamp:
                final = min(final, len(waiting) - 1)
            elif not 0 <= final < len(waiting):
                return False
            if final == place:
                return True
            # Only the positions of those waiting are rewritten: the one running and the finished stay put.
            order = [self._jobs[index] for index in waiting]
            order.insert(final, order.pop(place))
            for index, job in zip(waiting, order, strict=True):
                self._jobs[index] = job
        self._save()
        return True

    def remove(self, job_id: str) -> bool:
        """One waiting or finished, with its copy of the project. `False` if not, or if it is running."""
        with self._lock:
            job = next((job for job in self._jobs if job.id == job_id and job.state != RUNNING), None)
            if job is None:
                return False
            self._jobs.remove(job)
            if not any(job.state in _ACTIVE for job in self._jobs):
                # Nothing left of what was paused: the next one starts at once.
                self._paused = False
        _delete(job.package)
        self._save()
        return True

    def resume(self) -> None:
        with self._lock:
            if self._closed:
                return
            self._paused = False
            self._wake()
        self._save()

    def folder_of(self, job_id: str) -> Path | None:
        """Where the video of a finished job is."""
        with self._lock:
            job = next((job for job in self._jobs if job.id == job_id and job.state == DONE), None)
            return job.file.parent if job else None

    def close(self) -> None:
        """Stops the one running, waits for it to clean up and puts it back first; then saves the queue,
        paused, so that it can be resumed when the program opens again (C6). The copies of the projects that
        are no longer needed go."""
        with self._lock:
            self._closed = self._paused = True
            if job := self._running():
                job.cancel.set()
            thread = self._thread
        if thread:
            thread.join()
        # What was done is still known, but nothing else can be generated.
        with self._lock:
            finished = [job for job in self._jobs if job.state in _FINISHED]
            prepared, self._prepared = self._prepared, None
        self._save()
        for job in (*finished, *([prepared] if prepared else [])):
            _delete(job.package)

    # --- Saved queue (C6) ---

    def _save(self) -> None:
        """Of those running or waiting, in order. Never raises: the queue goes on without it."""
        with self._save_lock:
            with self._lock:
                content = {
                    "version": _SAVED_VERSION,
                    "paused": self._paused,
                    "jobs": [job.saved() for job in self._jobs if job.state in _ACTIVE],
                }
            path = self._folder / _SAVED
            try:
                if content["jobs"] or path.exists():
                    write_safely(path, json.dumps(content, ensure_ascii=False, indent=1).encode("utf-8"))
            except OSError:
                _log.exception("Could not save %s", path)

    def _restore(self) -> None:
        """What was left the last time, paused; one that was running, after a power cut, goes first again
        and its unfinished file goes. Copies of projects that nothing uses also go."""
        path = self._folder / _SAVED
        saved = _read_saved(path)
        for entry in saved:
            if job := self._restored(entry):
                self._jobs.append(job)
        self._paused = any(job.state in _ACTIVE for job in self._jobs)
        if self._jobs:
            _log.info("Resumed %s videos from the last time", len(self._jobs))
        used = {job.package.name for job in self._jobs}
        try:
            leftovers = [
                file
                for file in self._folder.iterdir()
                if file.is_file() and file.suffix in (".zip", ".partial") and file.name not in used
            ]
        except OSError:
            leftovers = []
        for file in leftovers:
            _delete(file)
        _delete_temporary_folders(Path(tempfile.gettempdir()))
        if saved or path.exists():
            self._save()

    def _restored(self, entry: dict) -> _Job | None:
        """`None` if `entry` is not valid; failed if its copy of the project cannot be read."""
        try:
            job_id = entry["id"]
            if not isinstance(job_id, str) or not re.fullmatch(r"[0-9a-f]{32}", job_id):
                raise ValueError("Invalid identifier")
            quality = next(item for item in QUALITIES if item.name == entry["quality"])
            limit = _size_limit(entry["maxBytes"], entry["mode"])
            stamp = (entry["videoSize"], entry["videoModified"])
            if not all(isinstance(value, int) and not isinstance(value, bool) for value in stamp):
                raise ValueError("Invalid video stamp")
            short_side = entry["shortSide"]
            if short_side is not None and (not isinstance(short_side, int) or limit is None):
                raise ValueError("Invalid short side")
            texts = [entry[key] for key in ("projectId", "projectName", "video", "folder", "name")]
            if not all(isinstance(text, str) for text in texts) or entry["state"] not in _ACTIVE:
                raise ValueError("Invalid entry")
            project_id, project_name, video, folder, name = texts
            partial = entry.get("partial")
        except (KeyError, StopIteration, TypeError, ValueError):
            _log.warning("Ignoring a saved video that is not valid: %r", entry)
            return None
        if isinstance(partial, str):
            _delete_partial(Path(partial))
        copy = self._folder / f"{job_id}.zip"
        try:
            project = read_package(copy)
        except RendererError:
            _log.exception("Could not read %s", copy)
            project = None
        order = _Order(project, project_name, Path(video), Path(folder), name, quality, limit, short_side)
        job = _Job(job_id, project_id, order, copy, stamp)
        if project is None:
            job.state, job.error, job.ended = FAILED, _NO_SAVED_COPY, next(self._ended)
        return job

    # --- The thread that generates ---

    def _positions(self) -> dict[str, int]:
        active = [job for job in self._jobs if job.state in _ACTIVE]
        return {job.id: position for position, job in enumerate(active, start=1)}

    def _running(self) -> _Job | None:
        return next((job for job in self._jobs if job.state == RUNNING), None)

    def _wake(self) -> None:
        """With the lock."""
        if self._working or self._paused:
            return
        self._working = True
        # Not a daemon: it has to stop FFmpeg and delete its files before the program ends.
        self._thread = Thread(target=self._work, name="videos")
        self._thread.start()

    def _work(self) -> None:
        keep_awake.keep_awake()
        try:
            while job := self._next():
                self._run(job)
        finally:
            keep_awake.allow_sleep()

    def _next(self) -> _Job | None:
        """The first one waiting, already running, with the same lock as `move`: what starts, has started."""
        with self._lock:
            job = None
            if not self._paused:
                job = next((job for job in self._jobs if job.state == WAITING), None)
            if job is None:
                self._working = False
                return None
            job.state = RUNNING
        self._save()
        return job

    def _run(self, job: _Job) -> None:
        order = job.order
        try:
            problem = _problem(job)
        except Exception:
            _log.exception("Unexpected error")
            problem = _UNEXPECTED
        if problem:
            _log.warning("%s Not generating %s from %s", problem, order.name, order.video)
            self._finish(job, FAILED, error=problem)
            return
        task = job.job
        assert task is not None
        _log.info(
            "Generating %s with quality %s, limit %s and short side %s from %s",
            task.output, task.quality.name, task.size_limit, task.short_side, task.video.path,
        )  # fmt: skip
        try:
            result = self._render(
                task, partial(self._progressed, job), job.cancel, on_partial=partial(self._started, job)
            )
        except JobCancelled:
            if self._back_to_queue(job):
                return
            _log.info("Cancelled")
            self._finish(job, CANCELLED)
        except RendererError as error:
            _log.exception("The job failed")
            self._finish(job, FAILED, error=str(error))
        except Exception:
            _log.exception("Unexpected error")
            self._finish(job, FAILED, error=_UNEXPECTED)
        else:
            _log.info("Finished: %s", result.file)
            # The name may not be the one it started with.
            self._finish(job, DONE, file=result.file, notices=tuple(result.notices))

    def _progressed(self, job: _Job, progress: Progress) -> None:
        with self._lock:
            job.progress = progress

    def _started(self, job: _Job, file: Path) -> None:
        """Its unfinished file exists: if the power goes, it has to be deleted when the program opens."""
        with self._lock:
            job.partial = file
        self._save()

    def _back_to_queue(self, job: _Job) -> bool:
        """If the program is closing, the one cancelled waits again, first (C6)."""
        with self._lock:
            if not self._closed:
                return False
            job.state, job.progress, job.partial, job.cancel = WAITING, None, None, Event()
        _log.info("Stopped to close; it will be first when resumed")
        return True

    def _finish(self, job: _Job, state: str, **details) -> None:
        with self._lock:
            job.state, job.ended, job.progress, job.partial = state, next(self._ended), None, None
            for key, value in details.items():
                setattr(job, key, value)
            finished = sorted(
                (job for job in self._jobs if job.state in _FINISHED), key=lambda job: job.ended
            )
            forgotten = finished[:-MAX_FINISHED]
            for old in forgotten:
                self._jobs.remove(old)
        for old in forgotten:
            _delete(old.package)
        self._save()


def _problem(job: _Job) -> str | None:
    """Why it cannot start now (C3): the video has to be the same one, and fit. One resumed after opening
    the program again reads its video here, and keeps it in `job.job`."""
    order = job.order
    try:
        stat = order.video.stat()
    except OSError:
        return _VIDEO_MISSING
    if (stat.st_size, stat.st_mtime_ns) != job.video_stamp:
        return _VIDEO_CHANGED
    if not order.folder.is_dir():
        return _FOLDER_MISSING
    if job.job is None:
        if order.project is None:
            return _NO_SAVED_COPY
        checks = check_inputs(None, order.video)
        if checks.video is None or checks.tools is None:
            return checks.errors[0] if checks.errors else _VIDEO_MISSING
        job.job = RenderJob(
            package=order.project,
            video=checks.video,
            tools=checks.tools,
            folder=order.folder,
            name=order.name,
            quality=order.quality,
            size_limit=order.size_limit,
            short_side=order.short_side,
        )
    shortage = space_shortage(job.job)
    return no_space(shortage) if shortage else None


def _read_saved(path: Path) -> list:
    """The saved jobs, in order; none if the file is not there, is damaged or is of another version."""
    try:
        content = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return []
    except (OSError, UnicodeError, ValueError):
        _log.exception("Could not read %s; the queue starts empty", path)
        return []
    if not isinstance(content, dict) or content.get("version") != _SAVED_VERSION:
        _log.warning("%s is of another version; the queue starts empty", path)
        return []
    jobs = content.get("jobs")
    return [entry for entry in jobs if isinstance(entry, dict)] if isinstance(jobs, list) else []


def _delete_partial(path: Path) -> None:
    """Only an unfinished result, as `render` names it: the path comes from a file anyone could edit."""
    if path.is_absolute() and path.suffix.lower() == ".mp4" and ".partial" in path.stem:
        _log.info("Deleting the unfinished %s", path)
        _delete(path)


def _delete_temporary_folders(temporary: Path) -> None:
    """Those of videos that were being made when the program was killed or the power went (D2 of
    `renderer-cierres-y-errores`). None is in use: there is only one window at a time."""
    # Only the names `tempfile` makes: the prefix and 8 random letters, digits or `_`. Not the self-test's
    # (`SELF_TEST_PREFIX`), nor another that happens to start the same, like that of `smoke-test.ps1`.
    name = re.compile(rf"{re.escape(TEMPORARY_PREFIX)}[a-z0-9_]{{8}}")
    try:
        folders = [
            folder
            for folder in temporary.glob(f"{TEMPORARY_PREFIX}*")
            if folder.is_dir() and name.fullmatch(folder.name)
        ]
    except OSError:
        _log.exception("Could not look for temporary folders in %s", temporary)
        return
    for folder in folders:
        _log.info("Deleting the temporary folder %s", folder)
        shutil.rmtree(folder, ignore_errors=True)
        if folder.exists():
            _log.warning("Could not delete the temporary folder %s", folder)


def _delete(path: Path) -> None:
    try:
        path.unlink(missing_ok=True)
    except OSError:
        _log.exception("Could not delete %s", path)


def check_video(path: Path) -> dict:
    """What can be known about a video on its own."""
    details = {"found": path.is_file(), "name": path.name, "folder": str(path.parent)}
    if not details["found"]:
        return details | {"width": None, "height": None, "durationMs": None, "errors": [], "warnings": []}
    checks = check_inputs(None, path)
    for error in checks.errors:
        _log.warning("%s (video: %s)", error, path)
    video = checks.video
    return details | {
        "width": video.width if video else None,
        "height": video.height if video else None,
        "durationMs": video.duration_ms if video else None,
        "errors": list(checks.errors),
        "warnings": list(checks.warnings),
    }


def check_limit(path: Path, max_bytes: int, mode: str, intro_ms: int = 0, closing_ms: int = 0) -> dict:
    """What will happen with a size limit, to be shown while it is typed (D7): `errors` if the video cannot
    be read; `limit` otherwise."""
    _size_limit(max_bytes, mode)
    for screens_ms in (intro_ms, closing_ms):
        if isinstance(screens_ms, bool) or not isinstance(screens_ms, int) or screens_ms < 0:
            raise ValueError("Invalid duration of the screens")
    try:
        video = _probe_cached(path)
    except RendererError as error:
        return {"errors": [str(error)], "limit": None}
    estimate = estimate_limit(
        video, max_bytes, intro_ms, closing_ms=closing_ms, original_bytes=original_bytes(video)
    )
    errors = [] if estimate.fits else [too_small(estimate)]
    return {"errors": errors, "limit": _limit_details(estimate)}


def too_small(estimate: LimitEstimate) -> str:
    return (
        "El peso máximo es demasiado pequeño para este vídeo: como mínimo, "
        f"{format_size(estimate.minimum_bytes, up=True)}."
    )


def _size_limit(max_bytes: int | None, mode: str) -> SizeLimit | None:
    if mode not in MODES:
        raise ValueError("Unknown mode")
    if max_bytes is None:
        return None
    if isinstance(max_bytes, bool) or not isinstance(max_bytes, int) or max_bytes <= 0:
        raise ValueError("Invalid size limit")
    return SizeLimit(max_bytes, slow=mode == "slow")


_probed: dict[tuple, VideoInfo] = {}
_probed_lock = Lock()


def _probe_cached(path: Path) -> VideoInfo:
    """Reading a video takes a while and the limit changes as it is typed. Raises `RendererError`."""
    try:
        stat = path.stat()
    except OSError as error:
        raise RendererError("No se encuentra el archivo de vídeo.") from error
    key = (str(path), stat.st_size, stat.st_mtime_ns)
    with _probed_lock:
        if key in _probed:
            return _probed[key]
    checks = check_inputs(None, path)
    if checks.video is None:
        raise RendererError(checks.errors[0] if checks.errors else "No se puede leer el vídeo.")
    with _probed_lock:
        # Only the last one: it is the one being chosen.
        _probed.clear()
        _probed[key] = checks.video
    return checks.video


def _limit_details(estimate: LimitEstimate) -> dict:
    return {
        **_option_details(estimate.current),
        "fits": estimate.fits,
        "minimumBytes": estimate.minimum_bytes,
        "unneeded": estimate.unneeded,
        "approximate": estimate.approximate,
        "proposal": _option_details(estimate.proposal) if estimate.proposal else None,
        "neededBytes": estimate.needed_bytes,
    }


def _option_details(option: Option) -> dict:
    return {
        "width": option.width,
        "height": option.height,
        "shortSide": option.short_side,
        "level": option.level,
        "estimatedBytes": option.estimated_bytes,
    }


def output_name(chosen: str | None, match: str) -> str:
    """Without extension: the chosen name or, if it has nothing usable, that of the match (N3)."""
    name = _file_name(chosen or "") or _file_name(match) or "partido"
    return f"_{name}" if _RESERVED.match(name) else name


def _file_name(text: str) -> str:
    """Without what Windows does not accept in a file name."""
    name = " ".join(re.sub(r'[<>:"/\\|?*\x00-\x1f]+', " ", text).split()).rstrip(" .")
    if name.lower().endswith(".mp4"):
        name = name[: -len(".mp4")]
    return name.strip(" .")[:_MAX_NAME].strip(" .")
