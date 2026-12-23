"""Checks that a generated file is what it should be before it is given as good."""

import logging
from pathlib import Path

from .errors import RendererError, ToolTimeout
from .ffmpeg_tools import READ_TIMEOUT_MESSAGE, FFmpegTools, run_tool
from .video_info import LOCAL_ONLY, VideoInfo, ffprobe

_log = logging.getLogger(__name__)
_TIMEOUT = 120
_TOLERANCE_MS = 1000
# Before the expected end, where the last frame is looked for.
_TAIL_MS = 10_000
# Seconds. If an interval has no end, ffprobe sometimes stops before the end of the file.
_FOREVER = 1_000_000
_CHECK_TIMEOUT = "No se ha podido comprobar el vídeo generado: ha tardado demasiado."


def original_end_ms(video: VideoInfo, tools: FFmpegTools) -> int:
    """Instant at which the last frame of the original should be."""
    if video.exact_duration:
        # Better than looking for it: a truncated video would seem to be right.
        return _header_end_ms(video)
    try:
        end = _last_frame_ms(video.path, video.stream_index, video.duration_ms, tools)
    except RendererError:
        end = None
    return _header_end_ms(video) if end is None else end


def _header_end_ms(video: VideoInfo) -> int:
    return max(0, video.duration_ms - round(1000 / video.frame_rate))


def _last_frame_ms(
    path: Path, stream: int, duration_ms: int, tools: FFmpegTools, timeout_message: str = READ_TIMEOUT_MESSAGE
) -> int | None:
    """From the start of the file."""
    start = max(0, duration_ms - _TAIL_MS) / 1000
    data = ffprobe(
        path, tools, "-select_streams", str(stream), "-read_intervals", f"{start:.3f}%+{_FOREVER}",
        "-show_entries", "packet=pts_time:format=start_time", timeout_message=timeout_message,
    )  # fmt: skip
    times = [float(packet["pts_time"]) for packet in data.get("packets", []) if "pts_time" in packet]
    if not times:
        return None
    return round((max(times) - float(data.get("format", {}).get("start_time", 0))) * 1000)


def check_result(
    path: Path, video: VideoInfo, tools: FFmpegTools, *, end_ms: int, audio_streams: int
) -> None:
    """Raises `RendererError` if it is incomplete or unlike the original video."""
    problem = _problem(path, video, tools, end_ms, audio_streams)
    if problem:
        _log.error("%s: %s", path.name, problem)
        raise RendererError(f"El archivo generado no es correcto y se ha descartado: {problem}.")


def _problem(
    path: Path, video: VideoInfo, tools: FFmpegTools, end_ms: int, audio_streams: int
) -> str | None:
    if not _is_complete(path):
        return "está incompleto"
    try:
        streams = ffprobe(path, tools, "-show_streams", timeout_message=_CHECK_TIMEOUT).get("streams", [])
        videos = [stream for stream in streams if stream.get("codec_type") == "video"]
        if len(videos) != 1 or videos[0].get("codec_name") != "h264":
            return "no contiene el vídeo"
        size = videos[0].get("width"), videos[0].get("height")
        if size != (video.width, video.height):
            return f"mide {size[0]}x{size[1]} en lugar de {video.width}x{video.height}"
        if sum(stream.get("codec_type") == "audio" for stream in streams) != audio_streams:
            return "falta el audio"
        end = _last_frame_ms(path, videos[0]["index"], end_ms, tools, _CHECK_TIMEOUT)
        if end is None or abs(end - end_ms) > _TOLERANCE_MS + 2000 / video.frame_rate:
            return "no dura lo mismo que el original, que puede estar dañado"
        if not _decodes_at(path, end, tools):
            return "no se puede reproducir hasta el final"
    except ToolTimeout:
        # Not that the file is bad: it could not be checked.
        raise
    except RendererError:
        return "no se puede leer"
    return None


def _is_complete(path: Path) -> bool:
    """An MP4 is a sequence of boxes with their size; FFmpeg would open a file without its end."""
    position, kinds = 0, set()
    try:
        total = path.stat().st_size
        with path.open("rb") as file:
            while position < total:
                file.seek(position)
                header = file.read(16)
                size, kind = int.from_bytes(header[:4]), header[4:8]
                if size == 1:
                    size = int.from_bytes(header[8:16])
                # 0 means "until the end", and is what FFmpeg leaves if it does not finish.
                if size < 8:
                    return False
                kinds.add(kind)
                position += size
    except OSError:
        return False
    return position == total and {b"moov", b"mdat"} <= kinds


def _decodes_at(path: Path, end_ms: int, tools: FFmpegTools) -> bool:
    start = max(0, end_ms - 1000) / 1000
    result = run_tool(
        tools.ffmpeg, "-v", "error", *LOCAL_ONLY, "-ss", f"{start:.3f}", "-i", str(path), "-map", "0:v:0",
        "-f", "framecrc", "-", timeout=_TIMEOUT,
        timeout_message=_CHECK_TIMEOUT,
    )  # fmt: skip
    # One line per frame, after the header.
    return result.returncode == 0 and any(
        line and not line.startswith("#") for line in result.stdout.splitlines()
    )
