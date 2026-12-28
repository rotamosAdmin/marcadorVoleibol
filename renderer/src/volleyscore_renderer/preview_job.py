"""The preview being generated or watched: only one, in a thread of its own, outside the queue (D6 of
`ajustes-de-imagen`)."""

import logging
import shutil
import tempfile
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from threading import Event, Lock, Thread
from uuid import uuid4

from . import keep_awake
from .errors import JobCancelled, RendererError
from .image_adjustments import NO_ADJUSTMENTS, ImageAdjustments
from .preflight import check_inputs, estimate_choice, too_small
from .preview import preview_start_ms, render_preview
from .render_job import TEMPORARY_PREFIX, Progress, RenderJob
from .size_limit import Quality, SizeLimit, parse_limit, parse_quality
from .windows_files import retry_on_permission

_log = logging.getLogger(__name__)
_UNEXPECTED = "Se ha producido un error inesperado."
_NO_SPACE = "No se ha podido guardar la previsualización."
# The window may be letting go of the file.
_DELETE_ATTEMPTS = 11
_DELETE_WAIT_SECONDS = 0.2
RUNNING, DONE, FAILED, CANCELLED = "running", "done", "failed", "cancelled"


@dataclass(frozen=True)
class _Request:
    package: bytes
    video: Path
    ms: int
    quality: Quality
    limit: SizeLimit | None
    short_side: int | None
    image: ImageAdjustments


@dataclass(eq=False)
class _Preview:
    id: str
    request: _Request
    state: str = RUNNING
    cancel: Event = field(default_factory=Event)
    progress: Progress | None = None
    # Where it starts, once the video has been read: maybe before the moment asked for.
    start_ms: int | None = None
    url: str | None = None
    error: str | None = None
    folder: Path | None = None
    thread: Thread | None = None

    def details(self) -> dict:
        progress = self.progress if self.state == RUNNING else None
        return {
            "state": self.state,
            "phase": progress.phase if progress else None,
            "fraction": progress.fraction if progress else None,
            "remainingSeconds": progress.remaining_seconds if progress else None,
            "startMs": self.start_ms,
            "url": self.url,
            "error": self.error,
        }


class PreviewJobs:
    """`serve` gives the address from which the window can play a file. What is left in the temporary folder
    if the program is killed, `VideoJobs` deletes when it opens again."""

    def __init__(self, serve: Callable[[Path], str]):
        self._serve = serve
        self._lock = Lock()
        self._current: _Preview | None = None
        # Folders that could not be deleted yet.
        self._leftovers: list[Path] = []
        self._closed = False

    def start(
        self,
        package: bytes,
        video: Path,
        ms: int,
        quality: str,
        max_bytes: int | None = None,
        mode: str = "fast",
        short_side: int | None = None,
        image: ImageAdjustments = NO_ADJUSTMENTS,
    ) -> str:
        """From `ms` of the recording; the others, as in `VideoJobs.prepare`. Returns its id at once: what
        prevents it is also told by `status`. The previous one is stopped and deleted."""
        if isinstance(ms, bool) or not isinstance(ms, int) or ms < 0:
            raise ValueError("Invalid moment")
        limit = parse_limit(max_bytes, mode)
        if short_side is not None and limit is None:
            raise ValueError("A smaller size needs a size limit")
        request = _Request(package, video, ms, parse_quality(quality), limit, short_side, image)
        preview = _Preview(uuid4().hex, request)
        with self._lock:
            if self._closed:
                raise RuntimeError("The previews are closed")
            previous, self._current = self._current, preview
            if previous:
                previous.cancel.set()
            # Not a daemon: it has to stop FFmpeg and delete its files before the program ends.
            preview.thread = Thread(target=self._work, args=(preview, previous), name="preview")
            preview.thread.start()
        return preview.id

    def status(self, preview_id: str) -> dict | None:
        """`None` if it is no longer the last one, or it was cancelled and deleted."""
        with self._lock:
            preview = self._current
            return preview.details() if preview and preview.id == preview_id else None

    def cancel(self, preview_id: str) -> bool:
        """Stops it or, if it is ready, deletes it: nothing is left. `False` if it is no longer the last
        one."""
        with self._lock:
            preview = self._current
            if preview is None or preview.id != preview_id:
                return False
            self._current = None
            preview.cancel.set()
        self._discard(preview)
        return True

    def stop(self) -> None:
        """Only if it is being generated, without waiting: one that is ready can still be watched."""
        with self._lock:
            if self._current and self._current.state == RUNNING:
                self._current.cancel.set()

    def close(self) -> None:
        with self._lock:
            self._closed = True
            preview, self._current = self._current, None
            if preview:
                preview.cancel.set()
        if preview:
            self._discard(preview)
        self._delete_leftovers()

    def _discard(self, preview: _Preview) -> None:
        """Once its thread has ended, which also takes with it the one before."""
        if preview.thread:
            preview.thread.join()
        self._delete(preview)

    # --- The thread that generates ---

    def _work(self, preview: _Preview, previous: _Preview | None) -> None:
        try:
            if previous:
                # Only one FFmpeg at a time.
                self._discard(previous)
            self._delete_leftovers()
        except Exception:
            _log.exception("The previous preview could not be deleted")
        keep_awake.keep_awake()
        try:
            file = self._generate(preview)
        except JobCancelled:
            _log.info("Preview cancelled")
            self._finish(preview, CANCELLED)
        except RendererError as error:
            _log.warning("The preview failed: %s", error)
            self._finish(preview, FAILED, str(error))
        except OSError:
            _log.exception("The preview could not be saved")
            self._finish(preview, FAILED, _NO_SPACE)
        except Exception:
            _log.exception("Unexpected error")
            self._finish(preview, FAILED, _UNEXPECTED)
        else:
            with self._lock:
                # Cancelled at the last moment, it must not be served.
                ready = not preview.cancel.is_set()
                if ready:
                    preview.url, preview.state = self._serve(file), DONE
            if not ready:
                self._finish(preview, CANCELLED)
        finally:
            keep_awake.allow_sleep()

    def _generate(self, preview: _Preview) -> Path:
        request, cancel = preview.request, preview.cancel
        _stop_if(cancel)
        folder = preview.folder = Path(tempfile.mkdtemp(prefix=TEMPORARY_PREFIX))
        package = folder / "project.zip"
        package.write_bytes(request.package)
        checks = check_inputs(package, request.video)
        project, video, tools = checks.ready()
        estimate = estimate_choice(checks, request.limit, request.short_side)
        if estimate and not estimate.fits:
            raise RendererError(too_small(estimate))
        _stop_if(cancel)
        start_ms = preview_start_ms(request.ms, video.duration_ms)
        with self._lock:
            preview.start_ms = start_ms
        job = RenderJob(
            package=project,
            video=video,
            tools=tools,
            folder=folder,
            name="",
            quality=request.quality,
            size_limit=request.limit,
            short_side=request.short_side,
            image=request.image,
        )
        _log.info("Previewing %s from %s ms with %s", video.path, start_ms, request.image)

        def progressed(progress: Progress) -> None:
            with self._lock:
                preview.progress = progress

        return render_preview(job, start_ms, folder, progressed, cancel)

    def _finish(self, preview: _Preview, state: str, error: str | None = None) -> None:
        """Without a result: nothing is left."""
        self._delete(preview)
        with self._lock:
            preview.state, preview.error = state, error

    # --- Its files ---

    def _delete(self, preview: _Preview) -> None:
        folder, preview.folder = preview.folder, None
        if folder and not _delete_folder(folder):
            with self._lock:
                self._leftovers.append(folder)

    def _delete_leftovers(self) -> None:
        with self._lock:
            folders, self._leftovers = self._leftovers, []
        remaining = [folder for folder in folders if not _delete_folder(folder)]
        with self._lock:
            self._leftovers += remaining


def _stop_if(cancel: Event) -> None:
    if cancel.is_set():
        raise JobCancelled


def _delete_folder(folder: Path) -> bool:
    try:
        retry_on_permission(lambda: shutil.rmtree(folder), _DELETE_ATTEMPTS, _DELETE_WAIT_SECONDS)
    except FileNotFoundError:
        return True
    except OSError:
        _log.warning("Could not delete the preview in %s", folder, exc_info=True)
        return False
    return True
