"""How much the MP4 will weigh and, with a size limit, how much that will show (D1-D5 of
`limite-de-tamano-del-video`).

Without FFmpeg and without reading the disk: the size of the original is given as a number.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, replace
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .video_info import VideoInfo

COPIED_AUDIO = {"aac", "ac3", "alac", "eac3", "flac", "mp3", "opus"}
# FFmpeg cannot even decode it, such as the spatial audio that some phones add to the normal one.
UNKNOWN_AUDIO = {"", "none", "unknown"}
AUDIO_KBPS = 256


@dataclass(frozen=True)
class Quality:
    # The interface knows it by this name.
    name: str
    preset: str
    crf: int
    # Of an ordinary video, to estimate the size.
    bits_per_pixel: float


FAST = Quality("fast", "veryfast", 21, 0.18)
BALANCED = Quality("balanced", "faster", 20, 0.2)
HIGH = Quality("high", "medium", 18, 0.28)
QUALITIES = (FAST, BALANCED, HIGH)


def parse_quality(name: str) -> Quality:
    """The one chosen in the interface. Raises `ValueError` if there is no such one."""
    for quality in QUALITIES:
        if quality.name == name:
            return quality
    raise ValueError("Unknown quality")


# --- Size limit ---

# For the MP4 container and the small deviations of the encoder (D1).
_MARGIN = 0.95
# Below it there is hardly a picture.
MIN_VIDEO_BPS = 100_000
# Bits per pixel and frame from which each level starts (D4), calibrated with recordings of a camera in 4K and
# of a phone: 0.08 to 0.095 in Full HD looks good.
GOOD, SOME, POOR = "good", "some", "poor"
_LEVELS = ((GOOD, 0.08), (SOME, 0.04))
# Short sides that can be proposed, from the largest (D5).
SHORT_SIDES = (2160, 1440, 1080, 720)
# What x264 writes in the analysis, measured and rounded up: some statistics per frame and a few bytes per
# block of 16x16 pixels. Some GB for a set in 4K.
_ANALYSIS_BYTES_PER_FRAME = 400
_ANALYSIS_BYTES_PER_BLOCK = 4


@dataclass(frozen=True)
class SizeLimit:
    max_bytes: int
    # Two passes, "Lento"; otherwise one, "Rápido".
    slow: bool = False


# As the interface calls them: one pass or two.
MODES = ("fast", "slow")


def parse_limit(max_bytes: int | None, mode: str) -> SizeLimit | None:
    """The limit chosen in the interface, or `None` if there is none. Raises `ValueError` if not valid."""
    if mode not in MODES:
        raise ValueError("Unknown mode")
    if max_bytes is None:
        return None
    if isinstance(max_bytes, bool) or not isinstance(max_bytes, int) or max_bytes <= 0:
        raise ValueError("Invalid size limit")
    return SizeLimit(max_bytes, slow=mode == "slow")


def estimate_mp4_bytes(
    video: VideoInfo, quality: Quality, intro_ms: int = 0, closing_ms: int = 0, *, original_bytes: int
) -> int:
    """`original_bytes`: what the file of the recording takes, in all of these."""
    audio_bps, _ = audio_bps_of(video, intro_ms)
    screens_ms = intro_ms + closing_ms
    picture = _picture_bytes(video, quality, screens_ms, original_bytes)
    return round(picture + audio_bps / 8 * _seconds(video, screens_ms))


def _picture_bytes(video: VideoInfo, quality: Quality, screens_ms: int, original: int) -> float:
    bits = video.width * video.height * float(video.frame_rate) * video.duration_ms / 1000
    ordinary = bits * quality.bits_per_pixel / 8
    # A simple picture takes up little in both, and a complex one a lot; but the original may be hardly
    # compressed.
    picture = min(ordinary, original * 3) if original < ordinary else min(original, ordinary * 4)
    # The screens are still: they are counted as the recording, which is more than they take.
    return picture * (1 + screens_ms / max(1, video.duration_ms))


def _seconds(video: VideoInfo, screens_ms: int) -> float:
    """Of the result, with its screens before and after the recording."""
    return (video.duration_ms + screens_ms) / 1000


def audio_streams(video: VideoInfo) -> list[int]:
    """Those that go into the MP4."""
    return [index for index, codec in enumerate(video.audio_codecs) if codec not in UNKNOWN_AUDIO]


def audio_bps_of(video: VideoInfo, intro_ms: int = 0) -> tuple[int, bool]:
    """Of all the audio of the MP4, and whether it is known: if the file does not say it for a copied
    stream, it is taken as converted (D1)."""
    total, known = 0, True
    for stream in audio_streams(video):
        rate = video.audio_bitrates[stream] if stream < len(video.audio_bitrates) else None
        if intro_ms or video.audio_codecs[stream] not in COPIED_AUDIO:
            total += AUDIO_KBPS * 1000
        elif rate is None:
            total, known = total + AUDIO_KBPS * 1000, False
        else:
            total += rate
    return total, known


def available_video_bps(video: VideoInfo, max_bytes: int, intro_ms: int = 0, closing_ms: int = 0) -> int:
    """What is left for the picture of the whole result, screens included. Zero or less if nothing."""
    audio_bps, _ = audio_bps_of(video, intro_ms)
    return math.floor(max_bytes * _MARGIN * 8 / _seconds(video, intro_ms + closing_ms)) - audio_bps


def high_video_bps(video: VideoInfo, screens_ms: int, original_bytes: int) -> int:
    """What "Alta" is estimated to take, the same figure as `estimate_mp4_bytes`."""
    picture = _picture_bytes(video, HIGH, screens_ms, original_bytes)
    return math.ceil(picture * 8 / _seconds(video, screens_ms))


def _bytes_for(video: VideoInfo, video_bps: float, intro_ms: int, closing_ms: int) -> int:
    """The maximum that leaves that rate for the picture."""
    audio_bps, _ = audio_bps_of(video, intro_ms)
    return math.ceil((video_bps + audio_bps) * _seconds(video, intro_ms + closing_ms) / 8 / _MARGIN)


def bits_per_pixel(video: VideoInfo, video_bps: float) -> float:
    return video_bps / (video.width * video.height * float(video.frame_rate))


def level_of(bits: float) -> str:
    return next((level for level, start in _LEVELS if bits >= start), POOR)


def resized(video: VideoInfo, short_side: int | None) -> VideoInfo:
    """With the size of the result: the short side given, the same aspect and even sizes (D5)."""
    if short_side is None:
        return video
    long_side = max(video.width, video.height) * short_side / min(video.width, video.height)
    long_side = 2 * max(1, round(long_side / 2))
    short_side = 2 * max(1, round(short_side / 2))
    if video.width >= video.height:
        return replace(video, width=long_side, height=short_side)
    return replace(video, width=short_side, height=long_side)


def smaller_short_sides(video: VideoInfo) -> tuple[int, ...]:
    """Those that can be proposed, from the largest; none for 1280x720 or less."""
    return tuple(side for side in SHORT_SIDES if side < min(video.width, video.height))


@dataclass(frozen=True)
class Option:
    """A size of the result, with a size limit."""

    width: int
    height: int
    # `None` for that of the video.
    short_side: int | None
    bits_per_pixel: float
    level: str
    estimated_bytes: int


@dataclass(frozen=True)
class LimitEstimate:
    """What will happen with a size limit, before generating anything (D1, D4, D5)."""

    current: Option
    # The least that can be asked for.
    minimum_bytes: int
    # There is room at least for the audio.
    fits: bool
    # The limit is more than "Alta" needs: the video will weigh less.
    unneeded: bool
    # The audio rate was not known.
    approximate: bool
    # A smaller size with which it would not show as much, if the current one is poor: the largest without
    # loss or, if none, the largest where it shows a little.
    proposal: Option | None
    # If it is poor and no smaller size helps: what it would take to show only a little.
    needed_bytes: int | None


def estimate_limit(
    video: VideoInfo,
    max_bytes: int,
    intro_ms: int = 0,
    short_side: int | None = None,
    closing_ms: int = 0,
    *,
    original_bytes: int,
) -> LimitEstimate:
    """`short_side`, if the user has accepted a smaller size; it is then the current one."""
    _, known = audio_bps_of(video, intro_ms)
    minimum = _bytes_for(video, MIN_VIDEO_BPS, intro_ms, closing_ms)
    screens = (intro_ms, closing_ms)
    current = _option(video, max_bytes, screens, short_side, original_bytes)
    proposal = needed = None
    if current.level == POOR and short_side is None:
        options = [
            _option(video, max_bytes, screens, side, original_bytes) for side in smaller_short_sides(video)
        ]
        # The largest without loss, or else the largest where it only shows a little.
        proposal = next(
            (option for level in (GOOD, SOME) for option in options if option.level == level), None
        )
        if proposal is None:
            pixels = video.width * video.height * float(video.frame_rate)
            needed = _bytes_for(video, _LEVELS[-1][1] * pixels, *screens)
    output = resized(video, short_side)
    return LimitEstimate(
        current=current,
        minimum_bytes=minimum,
        fits=max_bytes >= minimum,
        unneeded=available_video_bps(output, max_bytes, *screens)
        > high_video_bps(output, sum(screens), original_bytes),
        approximate=not known,
        proposal=proposal,
        needed_bytes=needed,
    )


def _option(
    video: VideoInfo, max_bytes: int, screens: tuple[int, int], short_side: int | None, original_bytes: int
) -> Option:
    """`screens`: what those before and after the recording last."""
    output = resized(video, short_side)
    available = available_video_bps(output, max_bytes, *screens)
    high = high_video_bps(output, sum(screens), original_bytes)
    bits = bits_per_pixel(output, max(0, available))
    # With room for what "Alta" needs, nothing is lost, even if it is little for a simple picture.
    level = GOOD if available >= high else level_of(bits)
    audio_bps, _ = audio_bps_of(video, screens[0])
    # Asking for more than "Alta" needs does not make it bigger.
    estimated = round((max(0, min(available, high)) + audio_bps) * _seconds(video, sum(screens)) / 8)
    return Option(output.width, output.height, short_side, bits, level, estimated)


def analysis_bytes(video: VideoInfo, screens_ms: int = 0) -> int:
    """What the files of the analysis of two passes take, with `video` at the size of the result."""
    blocks = math.ceil(video.width / 16) * math.ceil(video.height / 16)
    frames = math.ceil(float(video.frame_rate) * _seconds(video, screens_ms))
    return frames * (_ANALYSIS_BYTES_PER_FRAME + blocks * _ANALYSIS_BYTES_PER_BLOCK)


def format_size(size: int, *, up: bool = False) -> str:
    """In the units of Windows. `up`, for a minimum: what is shown is enough."""
    unit, name = (1024**3, "GB") if size >= 1024**3 else (1024**2, "MB")
    value = math.ceil(size / unit * 10) / 10 if up else size / unit
    return f"{value:.1f} {name}".replace(".", ",")
