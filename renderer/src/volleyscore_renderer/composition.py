"""The final MP4: the intro, the video with the scoreboard, the closing screen, and its audio (D3, D12, F2).

With a size limit, how it is compressed; how much it weighs, in `size_limit`.
"""

from dataclasses import dataclass
from pathlib import Path

from .errors import RendererError
from .image_adjustments import NO_ADJUSTMENTS, ImageAdjustments
from .intro import ClosingImage, IntroImages, audio_filter, silence_until
from .overlay import KEEP_TIMESTAMPS, Overlay, composition_filter
from .size_limit import (
    AUDIO_KBPS,
    BALANCED,
    COPIED_AUDIO,
    HIGH,
    MIN_VIDEO_BPS,
    Quality,
    SizeLimit,
    audio_streams,
    available_video_bps,
    high_video_bps,
)
from .video_info import LOCAL_ONLY, VideoInfo

# Of the average rate, in two passes.
_SLOW_CEILING = 1.5
# Of the analysis, in the folder of the overlay, where FFmpeg runs.
_ANALYSIS_FILE = "analysis"


@dataclass(frozen=True)
class Encoding:
    """How the picture is compressed. Rates in bits per second."""

    preset: str
    crf: int | None = None
    # One pass: constant quality with a ceiling (D2).
    max_rate: int | None = None
    # Two passes: average rate (D3).
    rate: int | None = None

    @property
    def passes(self) -> int:
        return 2 if self.rate else 1

    def args(self, pass_number: int | None = None) -> list[str]:
        if self.rate:
            # Without a ceiling, x264 can double the rate with a picture that is very hard to compress.
            ceiling = round(self.rate * _SLOW_CEILING)
            return [
                "-preset", self.preset, "-b:v", str(self.rate), "-maxrate", str(ceiling),
                "-bufsize", str(2 * self.rate), "-pass", str(pass_number or 2),
                "-passlogfile", _ANALYSIS_FILE,
            ]  # fmt: skip
        args = ["-preset", self.preset, "-crf", str(self.crf)]
        if self.max_rate:
            args += ["-maxrate", str(self.max_rate), "-bufsize", str(2 * self.max_rate)]
        return args


def encoding_for(
    quality: Quality,
    limit: SizeLimit | None,
    video: VideoInfo,
    intro_ms: int = 0,
    closing_ms: int = 0,
    *,
    original_bytes: int,
) -> Encoding:
    """`video` with the size of the result. Without a limit, that of the quality, as before.
    `original_bytes`: what the file of the recording takes."""
    if limit is None:
        return Encoding(quality.preset, quality.crf)
    available = max(MIN_VIDEO_BPS, available_video_bps(video, limit.max_bytes, intro_ms, closing_ms))
    if limit.slow:
        # Not more than "Alta" would need: it would only make the file bigger (D3).
        high = high_video_bps(video, intro_ms + closing_ms, original_bytes)
        return Encoding(BALANCED.preset, rate=min(available, high))
    return Encoding(BALANCED.preset, HIGH.crf, max_rate=available)


def check_even(width: int, height: int) -> None:
    """Raises `RendererError` if the MP4 cannot have that size."""
    if width % 2 or height % 2:
        raise RendererError(
            f"El vídeo mide {width}x{height} píxeles y el vídeo final solo admite medidas pares."
        )


def mp4_args(
    video: VideoInfo,
    overlay: Overlay,
    quality: Quality | Encoding,
    output: Path,
    intro: IntroImages | None = None,
    closing: ClosingImage | None = None,
    *,
    size: tuple[int, int] | None = None,
    pass_number: int | None = None,
    image: ImageAdjustments = NO_ADJUSTMENTS,
) -> list[str]:
    """To be run in the overlay folder, where the images of the screens also are. All of them prepared for
    `size`, that of the result if it is not that of the video.

    The first of two passes only writes the analysis, in that folder. Without screens, size, limit or image
    adjustments, the same command as before they existed.
    """
    width, height = size or (video.width, video.height)
    check_even(width, height)
    encoding = quality if isinstance(quality, Encoding) else Encoding(quality.preset, quality.crf)
    graph = composition_filter(video, overlay, intro, closing, size=size, image=image)
    analysis = encoding.passes == 2 and pass_number == 1
    total_ms = None
    if closing:
        total_ms = (intro.duration_ms if intro else 0) + video.duration_ms + closing.duration_ms
    audio = []
    for number, stream in enumerate(() if analysis else audio_streams(video)):
        if intro:
            # Copying cannot add the silence (F2).
            label = f"[audio{number}]"
            graph += ";" + audio_filter(f"[0:a:{stream}]", intro, label, total_ms)
            audio += ["-map", label, f"-c:a:{number}", "aac", f"-b:a:{number}", f"{AUDIO_KBPS}k"]
            continue
        audio += ["-map", f"0:a:{stream}"]
        if video.audio_codecs[stream] in COPIED_AUDIO:
            # With a closing screen it just ends before the picture, which players take as silence (S4).
            audio += [f"-c:a:{number}", "copy"]
        else:
            audio += [
                f"-c:a:{number}", "aac", f"-b:a:{number}", f"{AUDIO_KBPS}k",
                # Gaps become silence; otherwise what follows would be heard too early.
                f"-filter:a:{number}",
                "aresample=async=1" + ("" if total_ms is None else "," + silence_until(total_ms)),
            ]  # fmt: skip
    target = ["-an", "-f", "null", "-"] if analysis else [
        *audio, "-movflags", "+faststart", "-f", "mp4", str(output.absolute()),
    ]  # fmt: skip
    return [
        *LOCAL_ONLY, "-i", str(video.path), *overlay.input_args, *(intro.input_args if intro else ()),
        *overlay.layer_args, *overlay.sponsor_args, *(closing.input_args if closing else ()),
        "-filter_complex", graph, "-map", "[out]",
        "-c:v", "libx264", *encoding.args(pass_number), "-pix_fmt", "yuv420p", *KEEP_TIMESTAMPS, *target,
    ]  # fmt: skip


def audio_stream_count(video: VideoInfo) -> int:
    """In the MP4."""
    return len(audio_streams(video))


def audio_notices(video: VideoInfo, intro_ms: int = 0) -> list[str]:
    """What the user should know about the audio of the MP4."""
    used = {video.audio_codecs[stream] for stream in audio_streams(video)}
    if intro_ms and used:
        notices = [
            "El audio se ha convertido a AAC de alta calidad para añadir silencio durante la presentación."
        ]
    else:
        notices = [
            f"El audio está en un formato que no se admite en MP4 ({codec}): se convierte a AAC de alta "
            "calidad."
            for codec in sorted(used - COPIED_AUDIO)
        ]
    if audio_stream_count(video) < len(video.audio_codecs):
        notices.append("Se omite una pista de audio del vídeo porque su formato es desconocido.")
    return notices
