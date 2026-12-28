"""The whole process: from the package and the video to the finished file, or to nothing at all."""

import functools
import logging
import shutil
import tempfile
import time
from collections.abc import Callable, Iterator, Sequence
from contextlib import contextmanager
from dataclasses import dataclass
from itertools import count
from pathlib import Path
from threading import Event

from .composition import audio_notices, audio_stream_count, encoding_for, mp4_args
from .errors import JobCancelled, RendererError
from .ffmpeg_tools import FFmpegTools, run_ffmpeg
from .image_adjustments import NO_ADJUSTMENTS, ImageAdjustments
from .intro import ClosingImage, IntroImages, prepare_closing, prepare_intro
from .overlay import Overlay, prepare_overlay
from .project_package import ProjectPackage
from .result_check import check_result, original_end_ms
from .size_limit import (
    BALANCED,
    Quality,
    SizeLimit,
    analysis_bytes,
    estimate_mp4_bytes,
    format_size,
    resized,
)
from .video_info import VideoInfo, original_bytes
from .windows_files import retry_on_permission

_log = logging.getLogger(__name__)
_ATTEMPTS = 11
_RETRY_SECONDS = 0.2
# What `VideoJobs` deletes when it opens: if they are still there, the program ended without removing them.
TEMPORARY_PREFIX = "volleyscore-"
# That of the self-test, which may run while a window is open: it is not deleted.
SELF_TEST_PREFIX = f"{TEMPORARY_PREFIX}selftest-"

PREPARING = "Preparando el marcador"
# The first of two passes (D3 of `limite-de-tamano-del-video`).
ANALYZING = "Analizando el vídeo"
GENERATING = "Generando el vídeo"
CHECKING = "Comprobando el resultado"


@dataclass(frozen=True)
class RenderJob:
    package: ProjectPackage
    video: VideoInfo
    tools: FFmpegTools
    folder: Path
    # Of the file, without extension.
    name: str
    quality: Quality = BALANCED
    # If there is one, the quality is not used.
    size_limit: SizeLimit | None = None
    # Of the result, if the user has accepted a smaller size than that of the video.
    short_side: int | None = None
    # Of the recording.
    image: ImageAdjustments = NO_ADJUSTMENTS

    @property
    def output_video(self) -> VideoInfo:
        """The video with the size of the result."""
        return resized(self.video, self.short_side)

    @property
    def output(self) -> Path:
        """If that name is taken when it ends, the result gets a number (N4)."""
        return self.folder.absolute() / f"{self.name}.mp4"


@dataclass(frozen=True)
class Progress:
    """Of one phase. `None` if it is not known."""

    phase: str
    fraction: float | None = None
    remaining_seconds: float | None = None


@dataclass(frozen=True)
class RenderResult:
    file: Path
    notices: tuple[str, ...]


@dataclass(frozen=True)
class Shortage:
    needed: int
    free: int
    # On the disk of the temporary files, which only the analysis uses; otherwise, on that of the result.
    temporary: bool = False
    # Counting other videos of the queue.
    queued: bool = False


def output_bytes(job: RenderJob) -> int:
    """With a size limit, that is the size of the result; otherwise, an estimate."""
    limit = job.size_limit
    return (
        limit.max_bytes
        if limit
        else estimate_mp4_bytes(
            job.video,
            job.quality,
            job.package.intro.duration_ms,
            job.package.closing_ms,
            original_bytes=original_bytes(job.video),
        )
    )


def _analysis_bytes(job: RenderJob) -> int:
    limit = job.size_limit
    if not limit or not limit.slow:
        return 0
    return analysis_bytes(job.output_video, job.package.intro.duration_ms + job.package.closing_ms)


def space_shortage(
    job: RenderJob, waiting: Sequence[RenderJob] = (), running: tuple[RenderJob, float] | None = None
) -> Shortage | None:
    """If `job` may not fit, with the other videos of the queue: those `waiting`, and what is left of the one
    `running`, as a share of its result (C5). Only those that go to the same disk count. The analysis of two
    passes goes in the temporary folder, maybe on the same disk, and is deleted at the end of each video:
    only the biggest one counts."""
    try:
        disk = shutil.disk_usage(job.folder)
        others = sum(output_bytes(other) for other in waiting if _same_disk(other.folder, job.folder))
        if running and _same_disk(running[0].folder, job.folder):
            others += round(output_bytes(running[0]) * running[1])
        needed = output_bytes(job) + others
        analysis = max(_analysis_bytes(other) for other in (*waiting, job))
        temporary = Path(tempfile.gettempdir())
        same_disk = analysis and _same_disk(job.folder, temporary)
        free_temporary = disk.free if same_disk else shutil.disk_usage(temporary).free if analysis else 0
    except OSError:
        # `render` will explain it.
        return None
    if same_disk:
        needed += analysis
    if needed > disk.free:
        return Shortage(needed, disk.free, queued=others > 0)
    if analysis and not same_disk and analysis > free_temporary:
        return Shortage(analysis, free_temporary, temporary=True)
    return None


def space_warning(
    job: RenderJob, waiting: Sequence[RenderJob] = (), running: tuple[RenderJob, float] | None = None
) -> str | None:
    """To be shown before starting or queueing, as `space_shortage`."""
    shortage = space_shortage(job, waiting, running)
    if shortage is None:
        return None
    needed, free = format_size(shortage.needed), format_size(shortage.free)
    if shortage.temporary:
        return (
            "Puede faltar espacio en el disco de los archivos temporales: el análisis del vídeo puede "
            f"ocupar {needed} y quedan {free} libres."
        )
    if shortage.queued:
        return (
            f"Puede faltar espacio en el disco: con los vídeos en cola, pueden ocupar {needed} y quedan "
            f"{free} libres."
        )
    return f"Puede faltar espacio en el disco: el resultado puede ocupar {needed} y quedan {free} libres."


def no_space(shortage: Shortage) -> str:
    """Why a video of the queue does not start (C3)."""
    needed, free = format_size(shortage.needed), format_size(shortage.free)
    if shortage.temporary:
        return (
            "No hay espacio suficiente en el disco de los archivos temporales: el análisis del vídeo puede "
            f"ocupar {needed} y quedan {free} libres."
        )
    return f"No hay espacio suficiente en el disco: el vídeo puede ocupar {needed} y quedan {free} libres."


def _same_disk(first: Path, second: Path) -> bool:
    return first.absolute().anchor.lower() == second.absolute().anchor.lower()


def size_notice(job: RenderJob, file: Path) -> str | None:
    """How the size of the result compares with the limit, if it is worth saying. The video is already
    saved: if its size cannot be read, there is nothing to say, and that must not fail the job."""
    limit = job.size_limit
    if limit is None:
        return None
    try:
        size = file.stat().st_size
    except OSError:
        _log.warning("Could not read the size of %s", file, exc_info=True)
        return None
    if size > limit.max_bytes:
        return (
            f"El vídeo pesa {format_size(size)}, algo más que el máximo de {format_size(limit.max_bytes)}. "
            "Con «Lento» se ajusta mejor."
        )
    if size < limit.max_bytes * 0.8:
        return (
            f"El vídeo pesa {format_size(size)}: no ha hecho falta llegar al máximo de "
            f"{format_size(limit.max_bytes)}."
        )
    return None


def render(
    job: RenderJob,
    on_progress: Callable[[Progress], None] = lambda progress: None,
    cancel: Event | None = None,
    on_partial: Callable[[Path], None] = lambda path: None,
) -> RenderResult:
    """If it raises, with `RendererError` or `JobCancelled`, it leaves no file.

    `on_progress` may be called from another thread. `on_partial` receives the unfinished result as soon as
    it exists: only a power cut would leave it.
    """
    cancel = cancel or Event()
    if not job.folder.is_dir():
        raise RendererError("No se encuentra la carpeta de destino.")
    partial: Path | None = None
    try:
        with _temporary_folder() as folder:
            on_progress(Progress(PREPARING))
            # At the size of the result, so that they are sharp.
            overlay = prepare_overlay(job.package, job.output_video, Path(folder))
            intro = prepare_intro(job.package.intro, job.output_video, Path(folder))
            background = job.package.intro.background
            closing = prepare_closing(job.package.closing, background, job.output_video, Path(folder))
            _stop_if(cancel)
            partial = _create_partial(job.output)
            on_partial(partial)
            _make(job, overlay, intro, closing, partial, on_progress, cancel)
        _stop_if(cancel)
        file = _publish(partial, job.output)
    finally:
        if partial:
            _remove(partial)
    notices = audio_notices(job.video, job.package.intro.duration_ms)
    if size := size_notice(job, file):
        notices.append(size)
    return RenderResult(file, tuple(notices))


@contextmanager
def _temporary_folder() -> Iterator[str]:
    """`tempfile.TemporaryDirectory`, that says when it cannot delete it: the next start will try again."""
    temporary = tempfile.TemporaryDirectory(prefix=TEMPORARY_PREFIX, ignore_cleanup_errors=True)
    try:
        yield temporary.name
    finally:
        temporary.cleanup()
        if Path(temporary.name).exists():
            _log.warning("Could not delete the temporary folder %s", temporary.name)


def _stop_if(cancel: Event) -> None:
    if cancel.is_set():
        raise JobCancelled


def _create_partial(output: Path) -> Path:
    """Always a new file: one that already has that name may be the user's, even the original video."""
    for number in count(1):
        suffix = "" if number == 1 else f"-{number}"
        path = output.with_name(f"{output.stem}.partial{suffix}{output.suffix}")
        try:
            path.touch(exist_ok=False)
            return path
        except FileExistsError:
            continue
        except OSError as error:
            raise RendererError("No se puede escribir en la carpeta de destino.") from error


def _make(
    job: RenderJob,
    overlay: Overlay,
    intro: IntroImages | None,
    closing: ClosingImage | None,
    partial: Path,
    on_progress: Callable[[Progress], None],
    cancel: Event,
) -> None:
    video, tools, output = job.video, job.tools, job.output_video
    # The recording starts after the intro.
    intro_ms = intro.duration_ms if intro else 0
    closing_ms = closing.duration_ms if closing else 0
    end_ms = intro_ms + original_end_ms(video, tools) + closing_ms
    encoding = encoding_for(
        job.quality, job.size_limit, output, intro_ms, closing_ms, original_bytes=original_bytes(video)
    )
    size = (output.width, output.height) if job.short_side else None
    duration_ms = intro_ms + video.duration_ms + closing_ms
    make_args = functools.partial(
        mp4_args, video, overlay, encoding, partial, intro, closing, size=size, image=job.image
    )
    if encoding.passes == 2:
        # It only writes the analysis, in the temporary folder: if it is cancelled, it goes with it.
        args = make_args(pass_number=1)
        on_time = _phase_progress(duration_ms, on_progress, ANALYZING, another_pass=True)
        run_ffmpeg(tools, args, cwd=overlay.folder, cancel=cancel, on_time=on_time)
        _stop_if(cancel)
    args = make_args(pass_number=encoding.passes)
    on_time = _phase_progress(duration_ms, on_progress, GENERATING)
    run_ffmpeg(tools, args, cwd=overlay.folder, cancel=cancel, on_time=on_time)
    _stop_if(cancel)
    on_progress(Progress(CHECKING))
    check_result(partial, output, tools, end_ms=end_ms, audio_streams=audio_stream_count(video))


def _phase_progress(
    duration_ms: int, on_progress: Callable[[Progress], None], phase: str, *, another_pass: bool = False
) -> Callable[[int], None]:
    """With `another_pass`, the time left includes the next one, taken as long as this one."""
    start = time.monotonic()
    best = 0.0
    on_progress(Progress(phase, 0.0))

    def on_time(ms: int) -> None:
        nonlocal best
        best = max(best, min(1.0, ms / duration_ms))
        if best > 0:
            elapsed = time.monotonic() - start
            remaining = elapsed * (1 - best) / best + (elapsed / best if another_pass else 0)
            on_progress(Progress(phase, best, remaining))

    return on_time


def _publish(partial: Path, output: Path) -> Path:
    """Gives it its final name, or the first one with a number that is free. It never replaces a file."""
    for number in count():
        path = output.with_name(f"{output.stem} ({number}){output.suffix}") if number else output
        if path.exists():
            continue
        try:
            # On Windows it fails if it exists.
            retry_on_permission(lambda path=path: partial.rename(path), _ATTEMPTS, _RETRY_SECONDS)
        except FileExistsError:
            # It has just been created.
            continue
        except OSError as error:
            raise RendererError(f"No se ha podido guardar {path.name}.") from error
        return path


def _remove(path: Path) -> None:
    try:
        retry_on_permission(lambda: path.unlink(missing_ok=True), _ATTEMPTS, _RETRY_SECONDS)
    except OSError:
        _log.exception("Could not remove %s", path)
