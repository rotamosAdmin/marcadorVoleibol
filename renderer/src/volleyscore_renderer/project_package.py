"""Reads the ZIP that the interface creates. Documented in docs/formato-proyecto.md.

Entries are read by name into memory; nothing is extracted, so the paths in the ZIP are harmless (D9).
"""

import hashlib
import json
import math
import re
import zipfile
import zlib
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

from .errors import RendererError
from .safe_svg import check_svg

# Version 4 only adds friendly matches, which the renderer does not need to understand: it reads
# the timeline. Version 5 adds the custom cover: hidden states, transparent screens and layers (P4 of
# `portada-personalizable`); its pictures are embedded in the SVG. Version 6 adds the sponsor pieces and the
# closing screen (S5 of `patrocinadores-en-el-video`). Version 7 only adds matches that play every
# set, already in the timeline (T5 of `jugar-todos-los-sets`). Version 8 only adds court rotation, which
# never changes the scoreboard (D8 of `rotaciones-en-directo`). The web exports the lowest that fits.
SCHEMA_VERSION = 8
MIN_SCHEMA_VERSION = 3
# Uncompressed, everything that is read. Each frame embeds the team logos.
MAX_PACKAGE_BYTES = 500 * 1024 * 1024

_SOURCES = ("project.json", "design/scoreboard.json")
_TIMELINE = "overlay/timeline.json"
_FRAME_NAME = re.compile(r"overlay/frames/[0-9]{4,6}\.svg")
_SCREEN_NAME = re.compile(r"overlay/intro/[0-9]{4}\.svg")
_LAYER_NAME = re.compile(r"overlay/layers/[0-9]{4}\.svg")
_SPONSOR_NAME = re.compile(r"overlay/sponsors/[0-9]{4}\.svg")
_COLOR = re.compile(r"#[0-9a-fA-F]{6}")
# Of each intro screen, as the interface allows.
_MAX_SCREEN_MS = 30_000
_ANCHORS = {f"{v}-{h}" for v in ("top", "middle", "bottom") for h in ("left", "center", "right")}
_MAX_SIDE = 20_000
# Of a sponsor piece: it may have many logos in a row, with their slogans.
_MAX_PIECE_SIDE = 100_000
_MAX_TICKER_HEIGHT = 1080
_MAX_PIECES = 8
_MAX_FADE_MS = 5000
_TRY_AGAIN = "Vuelve a intentarlo."


@dataclass(frozen=True)
class OverlayState:
    from_ms: int
    # `None`: the scoreboard is not shown, because the cover is over the video.
    frame: str | None


@dataclass(frozen=True)
class IntroScreen:
    # SVG of SCREEN_WIDTH x SCREEN_HEIGHT, already checked to be safe.
    frame: str
    duration_ms: int
    # Without a background: the first frame of the recording is seen behind and around it (P3).
    transparent: bool = False


@dataclass(frozen=True)
class Layer:
    """A full-screen picture over the recording and the scoreboard, such as the cover (P4)."""

    # SVG of SCREEN_WIDTH x SCREEN_HEIGHT, already checked to be safe.
    frame: str
    # In times of the recording; `to_ms` not included.
    from_ms: int
    to_ms: int
    # Of the fade in and of the fade out.
    fade_ms: int


@dataclass(frozen=True)
class Intro:
    """What is shown before the recording (F1, F2); nothing if there are no screens."""

    # Around the screens if the video is not 16:9, as `#rrggbb`.
    background: str = "#000000"
    screens: tuple[IntroScreen, ...] = ()

    @property
    def duration_ms(self) -> int:
        return sum(screen.duration_ms for screen in self.screens)


@dataclass(frozen=True)
class SponsorFrames:
    """A sponsor piece made of still images, placed as the scoreboard."""

    # Of every frame, in design units.
    width: int
    height: int
    anchor: str
    offset_x: float
    offset_y: float
    # On appearing, on disappearing and between two frames; 0 for none.
    fade_ms: int
    # In strict time order, in times of the recording. With `None` it is not shown.
    states: tuple[OverlayState, ...]
    # SVG of each frame, already checked to be safe.
    frames: Mapping[str, str]

    @property
    def scale(self) -> float:
        return 1


@dataclass(frozen=True)
class SponsorTicker:
    """The ticker: a strip that repeats itself and moves to the left over a band as wide as the video."""

    # SVG of a single strip, without the band, already checked to be safe.
    strip: str
    # Of the strip, in design units; the band is as high.
    width: int
    height: int
    # `top` or `bottom`.
    edge: str
    # In widths of the video per second.
    speed: float
    # Of the band; the color, as `#rrggbb`.
    color: str
    opacity: float
    # In time order and without overlapping; the end, not included. `None`: until the end of the recording.
    # The strip starts again in each one.
    intervals: tuple[tuple[int, int | None], ...]


SponsorPiece = SponsorFrames | SponsorTicker


@dataclass(frozen=True)
class Closing:
    """The screen after the recording, over the background of the intro."""

    # SVG of SCREEN_WIDTH x SCREEN_HEIGHT, already checked to be safe.
    frame: str
    duration_ms: int


# Of every intro screen, in design units.
SCREEN_WIDTH, SCREEN_HEIGHT = 1920, 1080


@dataclass(frozen=True)
class ProjectPackage:
    name: str
    # Of every frame, in design units (D8).
    width: int
    height: int
    anchor: str
    # Distance to the edges, as a percentage of the width and the height of the video.
    offset_x: float
    offset_y: float
    scale: float
    # In strict time order. Nothing is shown before the first one.
    states: tuple[OverlayState, ...]
    # When the scoreboard disappears; `None`: at the end of the video.
    end_ms: int | None
    # SVG of each frame, already checked to be safe.
    frames: Mapping[str, str]
    intro: Intro = Intro()
    layers: tuple[Layer, ...] = ()
    # From the lowest to the highest, all of them under the scoreboard.
    sponsors: tuple[SponsorPiece, ...] = ()
    closing: Closing | None = None

    @property
    def closing_ms(self) -> int:
        return self.closing.duration_ms if self.closing else 0


def read_package(path: Path, max_bytes: int = MAX_PACKAGE_BYTES) -> ProjectPackage:
    """Raises `RendererError` if the package cannot be used to generate a video."""
    try:
        with zipfile.ZipFile(path) as archive:
            return _read(_Entries(archive, max_bytes))
    except FileNotFoundError as error:
        raise RendererError("No se encuentra el archivo del proyecto.") from error
    except zipfile.BadZipFile as error:
        raise RendererError("El archivo del proyecto no es un ZIP o está dañado.") from error
    except OSError as error:
        raise RendererError("No se ha podido abrir el archivo del proyecto.") from error
    # What `zipfile` raises while opening malformed files.
    except (ValueError, NotImplementedError, OverflowError) as error:
        raise RendererError("El archivo del proyecto está dañado.") from error


class _Entries:
    def __init__(self, archive: zipfile.ZipFile, max_bytes: int):
        self._archive = archive
        self._available = max_bytes
        self._infos = {info.filename: info for info in archive.infolist()}
        # With two entries of the same name, each program could read a different one.
        if len(self._infos) != len(archive.infolist()):
            raise RendererError("El archivo del proyecto está dañado: contiene nombres repetidos.")

    def read(self, name: str) -> bytes:
        info = self._infos.get(name)
        if info is None:
            raise RendererError(f"No es un proyecto de Marcador o está incompleto: falta el archivo {name}.")
        if info.flag_bits & 1:
            raise RendererError("El archivo del proyecto está protegido con contraseña.")
        damaged = RendererError(f"El archivo {name} del proyecto está dañado. {_TRY_AGAIN}")
        if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
            raise damaged
        self._available -= info.file_size
        if self._available < 0:
            raise RendererError("El contenido del proyecto ocupa demasiado.")
        try:
            # `zipfile` never returns more than the declared size, even if it is false, and checks the CRC.
            with self._archive.open(info) as file:
                content = file.read(info.file_size)
                # The CRC is only checked on reaching the end.
                file.read(1)
        except (zipfile.BadZipFile, zlib.error, EOFError, OSError, ValueError, RuntimeError) as error:
            raise damaged from error
        if len(content) != info.file_size:
            raise damaged
        return content

    def text(self, name: str) -> str:
        return _decode(name, self.read(name))

    def json(self, name: str) -> object:
        return _parse(name, self.read(name))


def _decode(name: str, content: bytes) -> str:
    try:
        return content.decode("utf-8")
    except UnicodeDecodeError as error:
        raise _invalid(name) from error


def _parse(name: str, content: bytes) -> object:
    try:
        return json.loads(_decode(name, content))
    except (ValueError, RecursionError) as error:
        raise _invalid(name) from error


def _invalid(name: str) -> RendererError:
    return RendererError(f"El archivo {name} del proyecto no es válido. {_TRY_AGAIN}")


def _read(entries: _Entries) -> ProjectPackage:
    # First: the rest of a newer package may be unrecognizable.
    _check_version(entries.json("metadata/version.json"))

    sources = {name: entries.read(name) for name in _SOURCES}
    project = _Object(_SOURCES[0], _parse(_SOURCES[0], sources[_SOURCES[0]]))
    _parse(_SOURCES[1], sources[_SOURCES[1]])
    name = project.child("match").text("name")

    timeline = _Object(_TIMELINE, entries.json(_TIMELINE))
    fingerprints = timeline.child("sources")
    for source, content in sources.items():
        if fingerprints.text(source) != hashlib.sha256(content).hexdigest():
            raise RendererError(f"El marcador no corresponde al proyecto. {_TRY_AGAIN}")

    if not timeline.flag("renderable"):
        reasons = timeline.texts("problems") or ["El proyecto está incompleto."]
        raise RendererError(
            "El proyecto no está listo para generar el vídeo. Complétalo:\n"
            + "\n".join(f"- {reason}" for reason in reasons)
        )

    size = timeline.child("size")
    width = size.integer("width", 1, _MAX_SIDE)
    height = size.integer("height", 1, _MAX_SIDE)
    anchor, offset_x, offset_y = _read_position(timeline)

    states = _read_states(timeline)
    end_ms = None if timeline.value("endMs") is None else timeline.integer("endMs", 0)
    if end_ms is not None and end_ms <= states[-1].from_ms:
        raise _invalid(_TIMELINE)

    return ProjectPackage(
        name=name,
        width=width,
        height=height,
        anchor=anchor,
        offset_x=offset_x,
        offset_y=offset_y,
        scale=timeline.number("scale", 0.01, 100),
        states=states,
        end_ms=end_ms,
        frames=_read_frames(entries, states, width, height),
        intro=_read_intro(entries, timeline.child("intro")),
        layers=_read_layers(entries, timeline.objects("layers") if timeline.has("layers") else []),
        sponsors=_read_sponsors(entries, timeline.child("sponsors")) if timeline.has("sponsors") else (),
        closing=_read_closing(entries, timeline.child("closing")) if timeline.has("closing") else None,
    )


def _read_position(item: "_Object") -> tuple[str, float, float]:
    position = item.child("position")
    anchor = position.text("anchor")
    if anchor not in _ANCHORS:
        raise _invalid(_TIMELINE)
    return anchor, position.number("offsetX", 0, 100), position.number("offsetY", 0, 100)


def _check_version(content: object) -> None:
    version = content.get("schema_version") if isinstance(content, dict) else None
    if type(version) is not int or version < 1:
        raise RendererError(f"El paquete no indica una versión válida. {_TRY_AGAIN}")
    if version > SCHEMA_VERSION:
        raise RendererError(
            "El paquete se creó con una versión posterior de Marcador. "
            "Actualiza el programa para poder usarlo."
        )
    if version < MIN_SCHEMA_VERSION:
        raise RendererError(f"El paquete es de una versión antigua que ya no se admite. {_TRY_AGAIN}")


def _read_states(timeline: "_Object", names: re.Pattern[str] = _FRAME_NAME) -> tuple[OverlayState, ...]:
    states: list[OverlayState] = []
    for item in timeline.objects("states"):
        frame = None if item.value("frame") is None else item.text("frame")
        state = OverlayState(item.integer("fromMs", 0), frame)
        in_order = not states or states[-1].from_ms < state.from_ms
        if not in_order or (frame is not None and not names.fullmatch(frame)):
            raise _invalid(_TIMELINE)
        states.append(state)
    if not states:
        raise _invalid(_TIMELINE)
    return tuple(states)


def _read_frames(
    entries: _Entries, states: tuple[OverlayState, ...], width: int, height: int
) -> dict[str, str]:
    frames = {}
    for name in dict.fromkeys(state.frame for state in states if state.frame is not None):
        frames[name] = _read_svg(entries, name, width, height)
    return frames


def _read_svg(entries: _Entries, name: str, width: int, height: int) -> str:
    content = entries.text(name)
    try:
        check_svg(content, width, height)
    except RendererError as error:
        raise RendererError(f"La imagen {name} del proyecto {error}. {_TRY_AGAIN}") from error
    return content


def _read_intro(entries: _Entries, intro: "_Object") -> Intro:
    background = intro.text("background")
    if not _COLOR.fullmatch(background):
        raise _invalid(_TIMELINE)
    screens = []
    for item in intro.objects("screens"):
        frame = item.text("frame")
        if not _SCREEN_NAME.fullmatch(frame) or any(screen.frame == frame for screen in screens):
            raise _invalid(_TIMELINE)
        transparent = item.has("transparent") and item.flag("transparent")
        screens.append(_Screen(frame, item.integer("durationMs", 1, _MAX_SCREEN_MS), transparent))
    return Intro(
        background,
        tuple(
            IntroScreen(_read_screen(entries, screen.frame), screen.duration_ms, screen.transparent)
            for screen in screens
        ),
    )


@dataclass(frozen=True)
class _Screen:
    frame: str
    duration_ms: int
    transparent: bool


def _read_layers(entries: _Entries, items: list["_Object"]) -> tuple[Layer, ...]:
    layers: list[Layer] = []
    for item in items:
        frame = item.text("frame")
        from_ms = item.integer("fromMs", 0)
        to_ms = item.integer("toMs", from_ms + 1, from_ms + _MAX_SCREEN_MS)
        fade_ms = item.integer("fadeMs", 0, (to_ms - from_ms) // 2)
        if not _LAYER_NAME.fullmatch(frame) or any(layer.frame == frame for layer in layers):
            raise _invalid(_TIMELINE)
        layers.append(Layer(frame, from_ms, to_ms, fade_ms))
    return tuple(
        Layer(_read_screen(entries, layer.frame), layer.from_ms, layer.to_ms, layer.fade_ms)
        for layer in layers
    )


def _read_screen(entries: _Entries, name: str) -> str:
    return _read_svg(entries, name, SCREEN_WIDTH, SCREEN_HEIGHT)


def _read_sponsors(entries: _Entries, sponsors: "_Object") -> tuple[SponsorPiece, ...]:
    items = sponsors.objects("pieces")
    if not 1 <= len(items) <= _MAX_PIECES:
        raise _invalid(_TIMELINE)
    return tuple(_read_piece(entries, item) for item in items)


def _read_piece(entries: _Entries, item: "_Object") -> SponsorPiece:
    kind = item.text("kind")
    if kind == "frames":
        return _read_sponsor_frames(entries, item)
    if kind == "ticker":
        return _read_ticker(entries, item)
    raise _invalid(_TIMELINE)


def _read_sponsor_frames(entries: _Entries, item: "_Object") -> SponsorFrames:
    size = item.child("size")
    width = size.integer("width", 1, _MAX_PIECE_SIDE)
    height = size.integer("height", 1, _MAX_PIECE_SIDE)
    anchor, offset_x, offset_y = _read_position(item)
    fade_ms = item.integer("fadeMs", 0, _MAX_FADE_MS)
    states = _read_states(item, _SPONSOR_NAME)
    frames = _read_frames(entries, states, width, height)
    return SponsorFrames(width, height, anchor, offset_x, offset_y, fade_ms, states, frames)


def _read_ticker(entries: _Entries, item: "_Object") -> SponsorTicker:
    size, background = item.child("size"), item.child("background")
    strip, edge, color = item.text("strip"), item.text("edge"), background.text("color")
    if not _SPONSOR_NAME.fullmatch(strip) or edge not in ("top", "bottom") or not _COLOR.fullmatch(color):
        raise _invalid(_TIMELINE)
    width = size.integer("width", 1, _MAX_PIECE_SIDE)
    height = size.integer("height", 1, _MAX_TICKER_HEIGHT)
    return SponsorTicker(
        strip=_read_svg(entries, strip, width, height),
        width=width,
        height=height,
        edge=edge,
        speed=item.number("speed", 0.001, 10),
        color=color,
        opacity=background.number("opacity", 0, 1),
        intervals=_read_intervals(item),
    )


def _read_intervals(ticker: "_Object") -> tuple[tuple[int, int | None], ...]:
    intervals: list[tuple[int, int | None]] = []
    # From when the next one can be; `None`, never: the last one has no end.
    free: int | None = 0
    for item in ticker.objects("intervals"):
        if free is None:
            raise _invalid(_TIMELINE)
        from_ms = item.integer("fromMs", free)
        free = None if item.value("toMs") is None else item.integer("toMs", from_ms + 1)
        intervals.append((from_ms, free))
    if not intervals:
        raise _invalid(_TIMELINE)
    return tuple(intervals)


def _read_closing(entries: _Entries, closing: "_Object") -> Closing:
    frame = closing.text("frame")
    duration_ms = closing.integer("durationMs", 1, _MAX_SCREEN_MS)
    if not _SPONSOR_NAME.fullmatch(frame):
        raise _invalid(_TIMELINE)
    return Closing(_read_screen(entries, frame), duration_ms)


class _Object:
    """Typed access to a JSON object; anything unexpected makes the file invalid."""

    def __init__(self, file: str, content: object):
        self._file = file
        if not isinstance(content, dict):
            raise _invalid(file)
        self._content = content

    def has(self, key: str) -> bool:
        return key in self._content

    def value(self, key: str) -> object:
        if key not in self._content:
            raise _invalid(self._file)
        return self._content[key]

    def child(self, key: str) -> "_Object":
        return _Object(self._file, self.value(key))

    def objects(self, key: str) -> list["_Object"]:
        return [_Object(self._file, item) for item in self._list(key)]

    def texts(self, key: str) -> list[str]:
        items = self._list(key)
        if not all(isinstance(item, str) for item in items):
            raise _invalid(self._file)
        return items

    def text(self, key: str) -> str:
        value = self.value(key)
        if not isinstance(value, str) or not value:
            raise _invalid(self._file)
        return value

    def flag(self, key: str) -> bool:
        value = self.value(key)
        if not isinstance(value, bool):
            raise _invalid(self._file)
        return value

    def integer(self, key: str, minimum: int, maximum: float = math.inf) -> int:
        value = self.value(key)
        # `type`, because `bool` is also an `int`.
        if type(value) is not int or not minimum <= value <= maximum:
            raise _invalid(self._file)
        return value

    def number(self, key: str, minimum: float, maximum: float = 1e6) -> float:
        value = self.value(key)
        # NaN does not pass the comparison.
        if type(value) not in (int, float) or not minimum <= value <= maximum:
            raise _invalid(self._file)
        return value

    def _list(self, key: str) -> list:
        value = self.value(key)
        if not isinstance(value, list):
            raise _invalid(self._file)
        return value
