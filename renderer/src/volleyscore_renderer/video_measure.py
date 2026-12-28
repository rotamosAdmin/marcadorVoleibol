"""Looks at some moments of the recording to propose its adjustments (D5 of `ajustes-de-imagen`)."""

import logging
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .auto_adjust import Measures, measure, suggest
from .errors import RendererError, ToolTimeout
from .ffmpeg_tools import FFmpegTools, run_tool
from .image_adjustments import ImageAdjustments
from .overlay import untagged_hd
from .render_job import TEMPORARY_PREFIX
from .video_info import LOCAL_ONLY, VideoInfo

_log = logging.getLogger(__name__)
MOMENTS = 24
# Of the recording: the start and the end are often of something else.
_FIRST, _LAST = 0.05, 0.95
# Whatever the shape of the video: what is measured does not depend on it.
_WIDTH, _HEIGHT = 160, 90
_TIMEOUT = 60
# At the same time: most of the wait is reading and decoding up to each moment.
_WORKERS = 4
_UNREADABLE = "No se puede analizar la grabación."


def suggest_adjustments(video: VideoInfo, tools: FFmpegTools) -> ImageAdjustments:
    """Of the recording as it is: whatever is chosen now does not count. Raises `RendererError`."""
    try:
        with tempfile.TemporaryDirectory(prefix=TEMPORARY_PREFIX, ignore_cleanup_errors=True) as folder:
            pool = ThreadPoolExecutor(_WORKERS, thread_name_prefix="measure")
            try:
                # Closed before the folder is deleted.
                measured = list(
                    pool.map(lambda ms: _measure(video, ms, tools, Path(folder)), moments(video.duration_ms))
                )
            finally:
                pool.shutdown(cancel_futures=True)
    except (OSError, ToolTimeout) as error:
        raise RendererError(_UNREADABLE) from error
    seen = [measures for measures in measured if measures]
    adjustments = suggest(seen)
    if adjustments is None:
        raise RendererError(_UNREADABLE)
    _log.info("Proposed %s from %s moments of %s", adjustments, len(seen), video.path)
    return adjustments


def moments(duration_ms: int) -> list[int]:
    step = (_LAST - _FIRST) / (MOMENTS - 1)
    return [int(duration_ms * (_FIRST + step * number)) for number in range(MOMENTS)]


def _measure(video: VideoInfo, ms: int, tools: FFmpegTools, folder: Path) -> Measures | None:
    """`None` if there is no picture there: the others are enough."""
    file = folder / f"{ms}.yuv"
    filters = [
        *(["setparams=colorspace=bt709"] if untagged_hd(video) else []),
        # The channels that the adjustments will get.
        f"scale={_WIDTH}:{_HEIGHT}:flags=area:out_range=tv",
        "format=yuv444p",
    ]
    result = run_tool(
        tools.ffmpeg, "-v", "error", "-y", *LOCAL_ONLY, "-ss", f"{ms // 1000}.{ms % 1000:03}",
        "-i", str(video.path), "-map", f"0:{video.stream_index}", "-vf", ",".join(filters),
        "-frames:v", "1", "-f", "rawvideo", str(file), timeout=_TIMEOUT,
    )  # fmt: skip
    data = file.read_bytes() if file.is_file() else b""
    size = _WIDTH * _HEIGHT
    if len(data) != 3 * size:
        _log.warning("No picture at %s ms (%s): %s", ms, result.returncode, result.stderr.strip()[-500:])
        return None
    return measure(data[:size], data[size : 2 * size], data[2 * size :])
