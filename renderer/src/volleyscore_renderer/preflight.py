"""Everything that has to be known before starting: what prevents it and what the user has to accept. Also
what the interface shows of a video and of a size limit while they are chosen."""

import base64
import logging
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from threading import Lock

from .errors import RendererError
from .ffmpeg_tools import FFmpegTools, find_ffmpeg
from .project_package import ProjectPackage, read_package
from .size_limit import (
    LimitEstimate,
    Option,
    SizeLimit,
    estimate_limit,
    format_size,
    parse_limit,
    smaller_short_sides,
)
from .video_frame import read_frame
from .video_info import VideoInfo, original_bytes, probe_video
from .video_measure import suggest_adjustments as measure_and_suggest

_log = logging.getLogger(__name__)
_MAX_LISTED = 10


@dataclass(frozen=True)
class Preflight:
    # `None` if it could not be read; the reason is in `errors`.
    package: ProjectPackage | None
    video: VideoInfo | None
    tools: FFmpegTools | None
    errors: tuple[str, ...]
    warnings: tuple[str, ...]

    def ready(self) -> tuple[ProjectPackage, VideoInfo, FFmpegTools]:
        """What is needed to generate, already checked; the warnings are for the user to accept. Raises
        `RendererError` with the first error, or `ValueError` if a path was not chosen."""
        if self.errors:
            raise RendererError(self.errors[0])
        if self.package is None or self.video is None or self.tools is None:
            raise ValueError("Both the package and the video are needed")
        return self.package, self.video, self.tools


def check_inputs(
    package_path: Path | None,
    video_path: Path | None,
    find_tools: Callable[[], FFmpegTools] = find_ffmpeg,
) -> Preflight:
    """Reports all the problems at once. Does not raise `RendererError`.

    A path not chosen yet is `None`: the other one is checked on its own.
    """
    errors: list[str] = []

    def attempt[T](action: Callable[[], T]) -> T | None:
        try:
            return action()
        except RendererError as error:
            errors.append(str(error))
            return None

    tools = attempt(find_tools)
    package = attempt(lambda: read_package(package_path)) if package_path else None
    video = attempt(lambda: probe_video(video_path, tools)) if tools and video_path else None

    warnings: list[str] = []
    if package and video:
        late_errors, late_warnings = _check_times(package, video)
        errors += late_errors
        warnings += late_warnings
    if video:
        warnings += _check_video(video)
    return Preflight(package, video, tools, tuple(errors), tuple(warnings))


def _check_times(package: ProjectPackage, video: VideoInfo) -> tuple[list[str], list[str]]:
    # At 0 the scoreboard appears with the video; it is not a change.
    changes = [state.from_ms for state in package.states if state.from_ms > 0]
    late = [time for time in changes if time >= video.duration_ms]
    if not late:
        return [], []
    end = format_time(video.duration_ms)
    if len(late) == len(changes):
        return [
            f"Todos los cambios del marcador son posteriores al final del vídeo ({end}). "
            "Comprueba que has elegido el vídeo de este partido."
        ], []
    times = ", ".join(format_time(time) for time in late[:_MAX_LISTED])
    if len(late) > _MAX_LISTED:
        times += f" y {len(late) - _MAX_LISTED} más"
    if len(late) == 1:
        return [], [f"1 cambio del marcador es posterior al final del vídeo ({end}) y no se verá: {times}."]
    return [], [
        f"{len(late)} cambios del marcador son posteriores al final del vídeo ({end}) y no se verán: {times}."
    ]


def _check_video(video: VideoInfo) -> list[str]:
    warnings = []
    if video.variable_frame_rate:
        warnings.append(
            "El vídeo tiene una frecuencia de fotogramas variable, algo habitual en los móviles. El "
            "resultado la conserva, pero algunos editores de vídeo no la admiten bien."
        )
    if video.hdr:
        warnings.append("El vídeo es HDR. El resultado no lo será y los colores pueden cambiar.")
    elif video.deep_color:
        warnings.append(
            "El vídeo tiene más de 8 bits de color. El resultado tendrá 8 y los degradados pueden perder "
            "calidad."
        )
    if video.interlaced:
        warnings.append(
            "El vídeo es entrelazado. El resultado se tratará como progresivo y pueden verse líneas en los "
            "movimientos rápidos."
        )
    if not video.square_pixels:
        warnings.append("El vídeo tiene píxeles no cuadrados. El marcador puede verse estirado.")
    return warnings


def format_time(ms: int) -> str:
    """`18:30.000` or `1:18:30.250`, as in the interface."""
    seconds, ms = divmod(ms, 1000)
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    prefix = f"{hours}:" if hours else ""
    return f"{prefix}{minutes:02}:{seconds:02}.{ms:03}"


# --- While the video and the size limit are chosen ---


def check_video(path: Path) -> dict:
    """What can be known about a video on its own."""
    details = {"found": path.is_file(), "name": path.name, "folder": str(path.parent)}
    if not details["found"]:
        return details | {"width": None, "height": None, "durationMs": None, "errors": [], "warnings": []}
    checks = check_inputs(None, path)
    for error in checks.errors:
        _log.warning("%s (video: %s)", error, path)
    video = checks.video
    return details | {
        "width": video.width if video else None,
        "height": video.height if video else None,
        "durationMs": video.duration_ms if video else None,
        "errors": list(checks.errors),
        "warnings": list(checks.warnings),
    }


def check_limit(path: Path, max_bytes: int, mode: str, intro_ms: int = 0, closing_ms: int = 0) -> dict:
    """What will happen with a size limit, to be shown while it is typed (D7): `errors` if the video cannot
    be read; `limit` otherwise."""
    parse_limit(max_bytes, mode)
    for screens_ms in (intro_ms, closing_ms):
        if isinstance(screens_ms, bool) or not isinstance(screens_ms, int) or screens_ms < 0:
            raise ValueError("Invalid duration of the screens")
    try:
        video = _probe_cached(path)
    except RendererError as error:
        return {"errors": [str(error)], "limit": None}
    estimate = estimate_limit(
        video, max_bytes, intro_ms, closing_ms=closing_ms, original_bytes=original_bytes(video)
    )
    errors = [] if estimate.fits else [too_small(estimate)]
    return {"errors": errors, "limit": limit_details(estimate)}


def video_frame(path: Path, ms: int) -> dict:
    """A picture of the recording at `ms`, a JPEG in base64, with the color matrix the adjustments need;
    `errors` if it cannot be read."""
    if isinstance(ms, bool) or not isinstance(ms, int) or ms < 0:
        raise ValueError("Invalid moment")
    try:
        frame = read_frame(_probe_cached(path), ms, find_ffmpeg())
    except RendererError as error:
        _log.warning("%s (video: %s, ms: %s)", error, path, ms)
        return {"errors": [str(error)], "frame": None}
    image = base64.b64encode(frame.jpeg).decode("ascii")
    return {"errors": [], "frame": {"image": image, "matrix": frame.matrix}}


def suggest_adjustments(path: Path) -> dict:
    """The adjustments proposed for the recording, all at 0 if it needs none; `errors` if it cannot be
    analyzed."""
    try:
        adjustments = measure_and_suggest(_probe_cached(path), find_ffmpeg())
    except RendererError as error:
        _log.warning("%s (video: %s)", error, path)
        return {"errors": [str(error)], "adjustments": None}
    return {"errors": [], "adjustments": adjustments.details()}


def estimate_choice(
    checks: Preflight, limit: SizeLimit | None, short_side: int | None
) -> LimitEstimate | None:
    """What will happen with the limit chosen, if any, once both the package and the video can be read. Raises
    `ValueError` if `short_side` is not one that can be proposed."""
    if limit is None or checks.video is None or checks.package is None:
        return None
    if short_side is not None and short_side not in smaller_short_sides(checks.video):
        raise ValueError("Not a size that can be proposed for this video")
    return estimate_limit(
        checks.video,
        limit.max_bytes,
        checks.package.intro.duration_ms,
        short_side,
        checks.package.closing_ms,
        original_bytes=original_bytes(checks.video),
    )


def too_small(estimate: LimitEstimate) -> str:
    return (
        "El peso máximo es demasiado pequeño para este vídeo: como mínimo, "
        f"{format_size(estimate.minimum_bytes, up=True)}."
    )


_probed: dict[tuple, VideoInfo] = {}
_probed_lock = Lock()


def _probe_cached(path: Path) -> VideoInfo:
    """Reading a video takes a while and the limit changes as it is typed. Raises `RendererError`."""
    try:
        stat = path.stat()
    except OSError as error:
        raise RendererError("No se encuentra el archivo de vídeo.") from error
    key = (str(path), stat.st_size, stat.st_mtime_ns)
    with _probed_lock:
        if key in _probed:
            return _probed[key]
    checks = check_inputs(None, path)
    if checks.video is None:
        raise RendererError(checks.errors[0] if checks.errors else "No se puede leer el vídeo.")
    with _probed_lock:
        # Only the last one: it is the one being chosen.
        _probed.clear()
        _probed[key] = checks.video
    return checks.video


def limit_details(estimate: LimitEstimate) -> dict:
    """As the interface expects it."""
    return {
        **_option_details(estimate.current),
        "fits": estimate.fits,
        "minimumBytes": estimate.minimum_bytes,
        "unneeded": estimate.unneeded,
        "approximate": estimate.approximate,
        "proposal": _option_details(estimate.proposal) if estimate.proposal else None,
        "neededBytes": estimate.needed_bytes,
    }


def _option_details(option: Option) -> dict:
    return {
        "width": option.width,
        "height": option.height,
        "shortSide": option.short_side,
        "level": option.level,
        "estimatedBytes": option.estimated_bytes,
    }
