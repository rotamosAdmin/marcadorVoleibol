"""Analyzes the match video with ffprobe."""

import json
import re
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

from .errors import RendererError
from .ffmpeg_tools import READ_TIMEOUT_MESSAGE, FFmpegTools, run_tool

_TIMEOUT = 60
# A video file must not make FFmpeg open network addresses.
LOCAL_ONLY = ("-protocol_whitelist", "file")
_HDR_TRANSFERS = {"smpte2084", "arib-std-b67"}
_INTERLACED_ORDERS = {"tt", "bb", "tb", "bt"}
_DEEP_PIXELS = re.compile(r"(?:p0|p2|p4|p|gray|x2rgb|x2bgr)(?:10|12|14|16)(?:le|be)$")
# Seconds of video that are looked at, at the start and in the middle, for a variable frame rate.
_SAMPLE_SECONDS = 5
# The last frames read of a sample may have gaps, because they are not stored in display order.
_REORDERED_FRAMES = 16


@dataclass(frozen=True)
class VideoInfo:
    path: Path
    stream_index: int
    duration_ms: int
    # Otherwise it is that of the whole file, whose audio may be longer.
    exact_duration: bool
    # As seen when played: the rotation is already applied.
    width: int
    height: int
    # Degrees counterclockwise, as FFmpeg gives it: 0, 90, 180 or 270.
    rotation: int
    # The average one if it is variable.
    frame_rate: Fraction
    variable_frame_rate: bool
    # FFmpeg's name; `None` if the file does not say it.
    color_matrix: str | None
    hdr: bool
    # More than 8 bits per channel.
    deep_color: bool
    square_pixels: bool
    interlaced: bool
    # Codec of each audio stream; empty if there is no audio.
    audio_codecs: tuple[str, ...]
    # Bits per second of each audio stream, in the same order; `None` if the file does not say it.
    audio_bitrates: tuple[int | None, ...] = ()


def original_bytes(video: VideoInfo) -> int:
    """What its file takes, for `size_limit`."""
    return video.path.stat().st_size


def probe_video(path: Path, tools: FFmpegTools) -> VideoInfo:
    """Raises `RendererError` if the file is not a readable video."""
    path = path.absolute()
    if not path.is_file():
        raise RendererError("No se encuentra el archivo de vídeo.")

    data = ffprobe(path, tools, "-show_streams", "-show_format")
    container = data.get("format", {})
    streams = data.get("streams", [])
    # FFmpeg also "plays" pictures and text files.
    formats = container.get("format_name", "").split(",")
    if any(name in ("image2", "tty") or name.endswith("_pipe") for name in formats):
        raise RendererError("El archivo elegido no es un vídeo.")
    # The cover of a song is also a video stream.
    videos = [
        stream
        for stream in streams
        if stream.get("codec_type") == "video" and not stream.get("disposition", {}).get("attached_pic")
    ]
    if not videos:
        raise RendererError("El archivo elegido no contiene vídeo.")
    stream = videos[0]

    stream_duration = _seconds(stream.get("duration"))
    duration = stream_duration or _seconds(container.get("duration"))
    average = _fraction(stream.get("avg_frame_rate"))
    rate = average or _fraction(stream.get("r_frame_rate"))
    width, height = stream.get("width", 0), stream.get("height", 0)
    if not (duration and rate and width > 0 and height > 0):
        raise _unreadable()
    index = stream["index"]
    _check_decodes(path, index, tools)

    rotation = _rotation(stream)
    if rotation % 180 == 90:
        width, height = height, width
    side_data = [item.get("side_data_type", "") for item in stream.get("side_data_list", [])]
    audios = [item for item in streams if item.get("codec_type") == "audio"]
    return VideoInfo(
        path=path,
        stream_index=index,
        duration_ms=round(duration * 1000),
        exact_duration=bool(stream_duration),
        width=width,
        height=height,
        rotation=rotation,
        frame_rate=rate,
        variable_frame_rate=_is_variable(path, index, duration, average, tools),
        color_matrix=stream.get("color_space") if stream.get("color_space") != "unknown" else None,
        hdr=stream.get("color_transfer") in _HDR_TRANSFERS or any("DOVI" in kind for kind in side_data),
        deep_color=bool(_DEEP_PIXELS.search(stream.get("pix_fmt", ""))),
        # "0:1" and no value mean unknown.
        square_pixels=_fraction(stream.get("sample_aspect_ratio")) in (None, 1),
        interlaced=stream.get("field_order") in _INTERLACED_ORDERS,
        audio_codecs=tuple(item.get("codec_name", "") for item in audios),
        audio_bitrates=tuple(_bitrate(item) for item in audios),
    )


def _unreadable() -> RendererError:
    return RendererError("No se puede leer el vídeo: está dañado o su formato no se admite.")


def ffprobe(
    path: Path, tools: FFmpegTools, *args: str, timeout_message: str = READ_TIMEOUT_MESSAGE
) -> dict:
    result = run_tool(
        tools.ffprobe, "-v", "error", "-of", "json", *LOCAL_ONLY, *args, str(path),
        timeout=_TIMEOUT, timeout_message=timeout_message,
    )  # fmt: skip
    if result.returncode != 0:
        raise _unreadable()
    try:
        return json.loads(result.stdout)
    except ValueError as error:
        raise _unreadable() from error


def _check_decodes(path: Path, index: int, tools: FFmpegTools) -> None:
    result = run_tool(
        tools.ffmpeg, "-v", "error", *LOCAL_ONLY, "-i", str(path), "-map", f"0:{index}",
        "-frames:v", "1", "-f", "framecrc", "-", timeout=_TIMEOUT,
    )  # fmt: skip
    # One line per frame, after the header. FFmpeg may succeed without having decoded any.
    frames = [line for line in result.stdout.splitlines() if line and not line.startswith("#")]
    if result.returncode != 0 or not frames:
        raise _unreadable()


def _bitrate(stream: dict) -> int | None:
    try:
        value = int(stream.get("bit_rate", ""))
    except ValueError:
        return None
    return value if value > 0 else None


def _rotation(stream: dict) -> int:
    for item in stream.get("side_data_list", []):
        if "rotation" in item:
            return round(float(item["rotation"]) / 90) * 90 % 360
    return 0


def _is_variable(
    path: Path, index: int, duration: Fraction, average: Fraction | None, tools: FFmpegTools
) -> bool:
    """Compares the instants of the frames: the rates in the header are not reliable."""
    starts = [Fraction(0)]
    if duration > 2 * _SAMPLE_SECONDS:
        starts.append(duration / 2)
    gaps: list[Fraction] = []
    for start in starts:
        # `%+#` would count packets; this is a duration. Short videos are read whole.
        length = _SAMPLE_SECONDS if len(starts) > 1 else 2 * _SAMPLE_SECONDS
        interval = f"{float(start):.3f}%+{length}" if start else f"%+{length}"
        data = ffprobe(
            path, tools, "-select_streams", str(index), "-read_intervals", interval,
            "-show_entries", "packet=pts_time,dts_time",
        )  # fmt: skip
        times = sorted(
            {
                time
                for packet in data.get("packets", [])
                if (time := _seconds(packet.get("pts_time") or packet.get("dts_time"))) is not None
            }
        )
        if len(starts) > 1:
            times = times[:-_REORDERED_FRAMES]
        gaps += [later - earlier for earlier, later in zip(times, times[1:], strict=False)]
    if len(gaps) < 2:
        return False
    mean = sum(gaps) / len(gaps)
    # Some containers round the instants to milliseconds.
    if max(gaps) - min(gaps) > max(Fraction(2, 1000), mean / 10):
        return True
    # Regular where sampled, but not at the pace of the whole video.
    return average is not None and abs(average * mean - 1) > Fraction(1, 100)


def _seconds(value: str | None) -> Fraction | None:
    try:
        return Fraction(value) if value else None
    except ValueError:
        return None


def _fraction(value: str | None) -> Fraction | None:
    """`30000/1001` or `1:1`; `None` if it is unknown."""
    try:
        return Fraction((value or "").replace(":", "/")) or None
    except (ValueError, ZeroDivisionError):
        return None
