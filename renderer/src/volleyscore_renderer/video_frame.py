"""A picture of the recording, without adjustments, for the interface to apply them (D4 of
`ajustes-de-imagen`). With FFmpeg and not the player of the window, which cannot open every video."""

import tempfile
from dataclasses import dataclass
from pathlib import Path

from .errors import RendererError
from .ffmpeg_tools import FFmpegTools, run_tool
from .overlay import untagged_hd
from .render_job import TEMPORARY_PREFIX
from .video_info import LOCAL_ONLY, VideoInfo

_TIMEOUT = 60
_MAX_SHORT_SIDE = 720
# Before a moment without any frame after it, where the last one is looked for.
_TAIL_MS = 2000
_FILE = "frame.jpg"
_OUTSIDE = "Ese momento está fuera del vídeo."
_UNREADABLE = "No se puede leer la imagen de ese momento."


@dataclass(frozen=True)
class VideoFrame:
    jpeg: bytes
    # Of the recording, "bt601", "bt709" or "bt2020": the adjustments are applied to its own channels, and the
    # same red has other values in each one.
    matrix: str


def read_frame(video: VideoInfo, ms: int, tools: FFmpegTools) -> VideoFrame:
    """As it is seen: turned and with square pixels, its short side of 720 at most. Raises `RendererError`."""
    if not 0 <= ms < video.duration_ms:
        raise RendererError(_OUTSIDE)
    try:
        with tempfile.TemporaryDirectory(prefix=TEMPORARY_PREFIX, ignore_cleanup_errors=True) as folder:
            file = Path(folder) / _FILE
            if not _extract(video, ms, tools, file, "-frames:v", "1"):
                # After the last frame: of those before, each one replaces the previous one.
                _extract(video, max(0, ms - _TAIL_MS), tools, file)
            jpeg = file.read_bytes() if file.is_file() else b""
    except OSError as error:
        raise RendererError(_UNREADABLE) from error
    if not jpeg:
        raise RendererError(_UNREADABLE)
    return VideoFrame(jpeg, _matrix(video))


def _extract(video: VideoInfo, ms: int, tools: FFmpegTools, file: Path, *options: str) -> bool:
    ratio = f"min(1,{_MAX_SHORT_SIDE}/min(iw*sar,ih))"
    filters = [
        *(["setparams=colorspace=bt709"] if untagged_hd(video) else []),
        # A JPEG is always bt601, full range.
        f"scale=w='max(2,round(iw*sar*{ratio}))':h='max(2,round(ih*{ratio}))'"
        ":out_color_matrix=bt601:out_range=pc",
        "setsar=1",
        "format=yuvj444p",
    ]
    result = run_tool(
        tools.ffmpeg, "-v", "error", "-y", *LOCAL_ONLY, "-ss", f"{ms // 1000}.{ms % 1000:03}",
        "-i", str(video.path), "-map", f"0:{video.stream_index}", "-vf", ",".join(filters), *options,
        "-q:v", "2", "-f", "image2", "-update", "1", str(file), timeout=_TIMEOUT,
    )  # fmt: skip
    return result.returncode == 0 and file.is_file() and file.stat().st_size > 0


def _matrix(video: VideoInfo) -> str:
    if untagged_hd(video) or video.color_matrix == "bt709":
        return "bt709"
    return "bt2020" if (video.color_matrix or "").startswith("bt2020") else "bt601"
