"""Thirty seconds of the final video, to see them before generating it (D6 of `ajustes-de-imagen`).

The same filter as the final video, without its screens, over the times of the recording: the scoreboard, the
layers and the sponsors need nothing else to be in their place.
"""

from collections.abc import Callable
from dataclasses import replace
from pathlib import Path
from threading import Event

from .composition import Encoding, check_even, encoding_for
from .errors import JobCancelled
from .ffmpeg_tools import run_ffmpeg
from .intro import silence_until
from .overlay import KEEP_TIMESTAMPS, Overlay, composition_filter, prepare_overlay
from .render_job import GENERATING, PREPARING, Progress, RenderJob, phase_progress
from .result_check import check_result, original_end_ms
from .size_limit import AUDIO_KBPS, audio_streams
from .video_info import LOCAL_ONLY, original_bytes

PREVIEW_MS = 30_000
FILE_NAME = "preview.mp4"
_TICKS_PER_MS = 90
# Without an index, FFmpeg may arrive after the moment, at the next whole picture: it is looked for earlier,
# more than what separates two of them in a camera.
_WITHOUT_INDEX = {".mts", ".m2ts", ".ts"}
_EARLIER_MS = 2000


def preview_start_ms(ms: int, duration_ms: int) -> int:
    """If there is less left, it starts earlier; and a shorter video is seen whole."""
    return max(0, min(ms, duration_ms - PREVIEW_MS))


def render_preview(
    job: RenderJob,
    start_ms: int,
    folder: Path,
    on_progress: Callable[[Progress], None] = lambda progress: None,
    cancel: Event | None = None,
) -> Path:
    """In `folder`, that already exists and where everything it needs is also written; the folder of `job` is
    not used. `start_ms`, from `preview_start_ms`. Raises `RendererError` or `JobCancelled`, and then what it
    leaves there is useless."""
    cancel = cancel or Event()
    video, output, tools = job.video, job.output_video, job.tools
    on_progress(Progress(PREPARING))
    overlay = prepare_overlay(job.package, output, folder)
    if cancel.is_set():
        raise JobCancelled
    file = folder / FILE_NAME
    duration_ms = min(PREVIEW_MS, video.duration_ms - start_ms)
    args = preview_args(job, overlay, _encoding(job), start_ms, file)
    on_time = phase_progress(duration_ms, on_progress, GENERATING)
    run_ffmpeg(tools, args, cwd=folder, cancel=cancel, on_time=on_time)
    if cancel.is_set():
        raise JobCancelled
    end_ms = min(original_end_ms(video, tools) - start_ms, duration_ms)
    check_result(file, output, tools, end_ms=end_ms, audio_streams=len(audio_streams(video)[:1]))
    return file


def _encoding(job: RenderJob) -> Encoding:
    """That of the whole video. With a size limit, always in one pass: the analysis of "Lento" would need all
    of it."""
    package, limit = job.package, job.size_limit
    return encoding_for(
        job.quality,
        replace(limit, slow=False) if limit else None,
        job.output_video,
        package.intro.duration_ms,
        package.closing_ms,
        original_bytes=original_bytes(job.video),
    )


def preview_args(
    job: RenderJob, overlay: Overlay, encoding: Encoding, start_ms: int, file: Path
) -> list[str]:
    """To be run in the folder of the overlay."""
    video, output = job.video, job.output_video
    check_even(output.width, output.height)
    end_ms = min(start_ms + PREVIEW_MS, video.duration_ms)
    read_ms = max(0, start_ms - _EARLIER_MS) if video.path.suffix.lower() in _WITHOUT_INDEX else start_ms
    overlay = overlay.between(read_ms, end_ms)
    size = (output.width, output.height) if job.short_side else None
    graph = composition_filter(video, overlay, size=size, image=job.image)
    # Cut again at both ends: `-t` counts from the first picture read, not from the moment asked for.
    start, end = start_ms * _TICKS_PER_MS, end_ms * _TICKS_PER_MS
    graph += f";[out]settb=1/90000,trim=start_pts={start}:end_pts={end},setpts=PTS-{start}[preview]"
    audio = []
    # The player only plays one.
    for stream in audio_streams(video)[:1]:
        # Not copied: it would start in the previous packet. Its gaps become silence, as in the final video,
        # and also what is left if it ends before, or even before this part.
        graph += (
            f";[0:a:{stream}]aresample=async=1,atrim=start={_seconds(start_ms)}:end={_seconds(end_ms)},"
            f"asetpts=PTS-{start_ms}/1000/TB,{silence_until(end_ms - start_ms)}[sound]"
        )
        audio = ["-map", "[sound]", "-c:a", "aac", "-b:a", f"{AUDIO_KBPS}k"]
    return [
        # The recording keeps its times, from 0, although it is read from the middle.
        "-copyts", "-start_at_zero", *LOCAL_ONLY, *(["-ss", _seconds(read_ms)] if read_ms else []),
        "-t", _seconds(end_ms - read_ms), "-i", str(video.path),
        *overlay.input_args, *overlay.layer_args, *overlay.sponsor_args,
        "-filter_complex", graph, "-map", "[preview]",
        "-c:v", "libx264", *encoding.args(), "-pix_fmt", "yuv420p", *KEEP_TIMESTAMPS, *audio,
        "-movflags", "+faststart", "-f", "mp4", str(file.absolute()),
    ]  # fmt: skip


def _seconds(ms: int) -> str:
    return f"{ms // 1000}.{ms % 1000:03}"
