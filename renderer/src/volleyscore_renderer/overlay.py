"""The scoreboard over time, for FFmpeg: one image per state and the list of when each one is seen (D3).

Over it, the full-screen layers, such as the cover over the video (P4 of `portada-personalizable`); under it,
the sponsor pieces (S4 of `patrocinadores-en-el-video`).
"""

import math
from dataclasses import dataclass, replace
from pathlib import Path, PurePosixPath

from .errors import RendererError
from .image_adjustments import NO_ADJUSTMENTS, ImageAdjustments, lut_filter
from .image_list import image_list, list_args
from .intro import ClosingImage, IntroImages, screens_filter
from .placement import Placement, even_position, place_scoreboard
from .project_package import Layer, ProjectPackage
from .rasterizer import rasterize, rasterize_screen, transparent
from .sponsors import SponsorImages, prepare_sponsors
from .video_info import VideoInfo

_LIST = "overlay.ffconcat"
_BLANK = "blank.png"
# Output options that keep the instant of every frame, also with a variable frame rate.
KEEP_TIMESTAMPS = (
    "-fps_mode", "passthrough", "-enc_time_base:v", "1:90000", "-video_track_timescale", "90000",
)  # fmt: skip


# Of the layers: often enough for the fades to look smooth.
_MIN_LAYER_RATE, _MAX_LAYER_RATE = 25, 120
_TICKS_PER_MS = 90


@dataclass(frozen=True)
class LayerImage:
    """A layer, as an image in the folder of the overlay."""

    name: str
    from_ms: int
    to_ms: int
    fade_ms: int
    # Its first milliseconds that are not drawn, always after it has faded in and before it fades out.
    skipped_ms: int = 0

    @property
    def first_ms(self) -> int:
        return self.from_ms + self.skipped_ms

    def since(self, ms: int) -> "LayerImage":
        """Without most of what comes before `ms`."""
        skipped = min(ms, self.to_ms - self.fade_ms) - self.from_ms
        return replace(self, skipped_ms=skipped) if skipped >= max(1, self.fade_ms) else self


@dataclass(frozen=True)
class Overlay:
    # FFmpeg has to run in it: some characters in the path of an image have a special meaning.
    folder: Path
    placement: Placement
    layers: tuple[LayerImage, ...] = ()
    # Frames per second of the layers.
    layer_rate: int = _MIN_LAYER_RATE
    sponsors: tuple[SponsorImages, ...] = ()

    @property
    def input_args(self) -> tuple[str, ...]:
        """Of the scoreboard. The layers go in other inputs, after those of the intro."""
        return list_args(_LIST)

    @property
    def layer_args(self) -> tuple[str, ...]:
        """One input per layer: its image repeated while it lasts."""
        args: list[str] = []
        for layer in self.layers:
            duration = _seconds(layer.to_ms - layer.first_ms)
            args += ["-loop", "1", "-framerate", str(self.layer_rate), "-t", duration, "-i", layer.name]
        return tuple(args)

    @property
    def sponsor_args(self) -> tuple[str, ...]:
        """One input per sponsor piece, after the layers."""
        return tuple(arg for piece in self.sponsors for arg in piece.input_args)

    def between(self, from_ms: int, to_ms: int) -> "Overlay":
        """The same, for a part of the recording: the layers, whose image is repeated for every frame, do not
        do it from the start, which would take much longer than the part itself."""
        layers = tuple(
            layer.since(from_ms) for layer in self.layers if layer.from_ms < to_ms and layer.to_ms > from_ms
        )
        return replace(self, layers=layers)


def prepare_overlay(package: ProjectPackage, video: VideoInfo, folder: Path) -> Overlay:
    """Writes the images and the list in an existing folder."""
    placement = place_scoreboard(package, video.width, video.height)
    size = (placement.width, placement.height)
    changes = [
        (state.from_ms, _BLANK if state.frame is None else _image_name(state.frame))
        for state in package.states
    ]
    if changes[0][0] > 0:
        changes.insert(0, (0, _BLANK))
    if package.end_ms is not None:
        changes.append((package.end_ms, _BLANK))
    try:
        (folder / _BLANK).write_bytes(transparent(*size))
        for name, svg in package.frames.items():
            (folder / _image_name(name)).write_bytes(rasterize(svg, *size))
        (folder / _LIST).write_text(image_list(changes, video.duration_ms), encoding="utf-8", newline="\n")
        layers = tuple(
            _write_layer(layer, number, video, folder) for number, layer in enumerate(package.layers, 1)
        )
        sponsors = prepare_sponsors(package.sponsors, video, folder)
    except OSError as error:
        raise RendererError("No se han podido guardar las imágenes del marcador.") from error
    rate = min(_MAX_LAYER_RATE, max(_MIN_LAYER_RATE, math.ceil(video.frame_rate)))
    return Overlay(folder, placement, layers, rate, sponsors)


def _write_layer(layer: Layer, number: int, video: VideoInfo, folder: Path) -> LayerImage:
    """Fitted and centered like the screens, but transparent around: the recording is seen (P4)."""
    name = f"layer-{number:04}.png"
    (folder / name).write_bytes(rasterize_screen(layer.frame, video.width, video.height, None))
    return LayerImage(name, layer.from_ms, layer.to_ms, layer.fade_ms)


def _image_name(frame: str) -> str:
    return PurePosixPath(frame).stem + ".png"


def composition_filter(
    video: VideoInfo,
    overlay: Overlay,
    intro: IntroImages | None = None,
    closing: ClosingImage | None = None,
    *,
    size: tuple[int, int] | None = None,
    image: ImageAdjustments = NO_ADJUSTMENTS,
) -> str:
    """With the video as input 0, the overlay as input 1, the intro, if any, as input 2, and then the layers
    of the overlay, its sponsor pieces and the closing screen. The result is `[out]`, in yuv420p.

    From the bottom: the recording, the sponsor pieces, the scoreboard and the layers.

    With `size`, the video is resized first, and the overlay and the intro have to be prepared for it: the
    scoreboard is drawn sharp, not resized (D6 of `limite-de-tamano-del-video`).

    `image` only changes the recording, also where a transparent screen lets it be seen (D3 of
    `ajustes-de-imagen`).
    """
    place = overlay.placement
    base = [f"[0:{video.stream_index}]settb=1/90000"]
    if untagged_hd(video):
        # The scoreboard would change its colors.
        base.append("setparams=colorspace=bt709")
    if size and size != (video.width, video.height):
        # The sizes keep the aspect, rounded to even numbers: the pixels stay square.
        base.append(f"scale={size[0]}:{size[1]},setsar=1")
    if image:
        # The tables are for 8 bits, limited range.
        base.append(f"scale=out_range=tv,format=yuv420p,{lut_filter(image)}")
    x, y, odd_x, odd_y = even_position(place.x, place.y)
    scoreboard = ["[1:v]format=rgba"]
    if odd_x or odd_y:
        scoreboard.append(f"pad=iw+{odd_x}:ih+{odd_y}:{odd_x}:{odd_y}:black@0")
    screens = [name for name, used in (("intro", intro), ("closing", closing)) if used]
    if screens:
        firsts = "".join(f"[{name}_first]" for name in screens)
        base.append(f"split={len(screens) + 1}[base]{firsts}")
    else:
        base[-1] += "[base]"
    recording = "[recording]" if screens else "[out]"
    scored = "[scored]" if overlay.layers else recording
    parts = [",".join(base)]
    first_layer = 3 if intro else 2
    first_sponsor = first_layer + len(overlay.layers)
    below = "[base]"
    for number, piece in enumerate(overlay.sponsors):
        target = f"[sponsored{number}]"
        parts.append(piece.filter(f"[{first_sponsor + number}:v]", below, target, f"sponsor{number}"))
        below = target
    parts.append(",".join(scoreboard) + "[scoreboard]")
    parts.append(f"{below}[scoreboard]overlay={x}:{y}:format=yuv420:shortest=1:eof_action=repeat{scored}")
    if overlay.layers:
        parts.append(_layers_filter(overlay.layers, first_layer, scored, recording))
    if intro:
        parts.append(screens_filter(intro, "[intro_first]", "[2:v]", "[intro]", "intro"))
    if closing:
        source = f"[{first_sponsor + len(overlay.sponsors)}:v]"
        parts.append(screens_filter(closing, "[closing_first]", source, "[closing]", "closing"))
    if screens:
        before, after = "[intro]" if intro else "", "[closing]" if closing else ""
        parts.append(f"{before}{recording}{after}concat=n={len(screens) + 1}:v=1:a=0[out]")
    return ";".join(parts)


def _layers_filter(layers: tuple[LayerImage, ...], first_input: int, source: str, output: str) -> str:
    """Each layer over the recording, after the scoreboard, in times of the recording: with an intro, before
    `concat`, so they move with it. Fading in and out and never outside its interval."""
    parts, current = [], source
    for number, layer in enumerate(layers):
        start, end, fade = _seconds(layer.from_ms), _seconds(layer.to_ms), _seconds(layer.fade_ms)
        fade_out = _seconds(layer.to_ms - layer.fade_ms)
        label = f"[layer{number}]"
        fades = ""
        if layer.fade_ms:
            if not layer.skipped_ms:
                fades = f",fade=t=in:st={start}:d={fade}:alpha=1"
            fades += f",fade=t=out:st={fade_out}:d={fade}:alpha=1"
        parts.append(
            f"[{first_input + number}:v]format=rgba,settb=1/90000,"
            f"setpts=PTS-STARTPTS+{layer.first_ms * _TICKS_PER_MS}{fades}{label}"
        )
        target = output if number == len(layers) - 1 else f"[layered{number}]"
        parts.append(
            f"{current}{label}overlay=0:0:format=yuv420:eof_action=pass:"
            f"enable='gte(t,{start})*lt(t,{end})'{target}"
        )
        current = target
    return ";".join(parts)


def _seconds(ms: int) -> str:
    """Exact, for FFmpeg."""
    return f"{ms // 1000}.{ms % 1000:03}"


def untagged_hd(video: VideoInfo) -> bool:
    """HD that does not say its color matrix: FFmpeg would take it for SD, players do not."""
    if video.color_matrix is not None:
        return False
    return max(video.width, video.height) >= 1280 or min(video.width, video.height) > 576
