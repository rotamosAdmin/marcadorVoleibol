"""Which adjustments a recording needs, from what is measured in some of its moments (D5 of
`ajustes-de-imagen`).

Without FFmpeg: `video_measure` takes the measures. The constants are a starting point, to be tuned with real
recordings (task 2.6).
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from statistics import median

from .image_adjustments import (
    BRIGHTNESS_STOPS,
    CONTRAST_GAIN,
    LIMIT,
    SHADOWS_UP,
    TEMPERATURE_U,
    TEMPERATURE_V,
    ImageAdjustments,
)

# No proposed value goes further.
MAX_PROPOSED = 40
# What would hardly be seen is not proposed: a correct picture stays at 0.
_MIN_PROPOSED = 5
# Light, from 0 to 1. A moment whose brightest part is below it is almost black: it says nothing.
_ALMOST_BLACK = 0.12
# Between them, half of the picture is neither dark nor light.
_MIDDLE_LOW, _MIDDLE_HIGH = 0.38, 0.62
# Below it, the dark quarter of the picture cannot be made out.
_DARK_QUARTER = 0.18
# From the darkest to the lightest; below it, the picture is flat.
_RANGE = 0.70
# Distance to gray of the most colorful tenth, from 0 to about 112. Below `_NO_COLOR` it is black and white.
_POOR_COLOR, _NO_COLOR = 16, 3
# Of a pixel that should be gray, at most: also with some cast. Relative to the color of the picture as well,
# so that a strong color that looks washed out is not taken for gray.
_GRAY_DISTANCE, _GRAY_SHARE_OF_COLOR = 16, 0.6
_GRAY_DARKEST, _GRAY_LIGHTEST = 0.15, 0.95
# Of the picture, to trust them.
_ENOUGH_GRAY = 0.05
# A cast this small, as a share of the whole range of the temperature, is left as it is.
_ACCEPTED_CAST = 0.15

_GRAY = 128
_BLACK, _WHITE = 16, 235


@dataclass(frozen=True)
class Measures:
    """Of a moment. Light from 0 to 1; color, as the distance to gray."""

    # Percentiles 1, 25, 50 and 99 of the light.
    darkest: float
    dark: float
    middle: float
    lightest: float
    # Percentile 90.
    color: float
    # How far the almost gray pixels are from gray, in `u` and `v`; `None` if there are too few.
    cast: tuple[float, float] | None


def measure(y: bytes, u: bytes, v: bytes) -> Measures:
    """From the channels of a picture, all of the same size, in 8 bits and limited range."""
    distances = [math.hypot(a - _GRAY, b - _GRAY) for a, b in zip(u, v, strict=True)]
    color = _percentile(sorted(distances), 90)
    near = min(_GRAY_DISTANCE, max(_NO_COLOR, color * _GRAY_SHARE_OF_COLOR))
    low, high = (_BLACK + (_WHITE - _BLACK) * light for light in (_GRAY_DARKEST, _GRAY_LIGHTEST))
    grays = [
        index
        for index, (light, distance) in enumerate(zip(y, distances, strict=True))
        if distance <= near and low <= light <= high
    ]
    cast = None
    if len(grays) >= len(y) * _ENOUGH_GRAY:
        cast = (median(u[index] for index in grays) - _GRAY, median(v[index] for index in grays) - _GRAY)
    lights = sorted(y)
    darkest, dark, middle, lightest = (_light(_percentile(lights, percent)) for percent in (1, 25, 50, 99))
    return Measures(darkest, dark, middle, lightest, color, cast)


def suggest(moments: Sequence[Measures]) -> ImageAdjustments | None:
    """For the whole recording, with the median of its moments, so that a strange one does not count. `None`
    if all of them are almost black."""
    seen = [moment for moment in moments if moment.lightest >= _ALMOST_BLACK]
    if not seen:
        return None
    darkest, dark, middle, lightest = (
        median(values)
        for values in zip(*((m.darkest, m.dark, m.middle, m.lightest) for m in seen), strict=True)
    )
    brightness = _proposed(_brightness(middle))
    power = 2 ** -(BRIGHTNESS_STOPS * brightness / LIMIT)
    # Each one, over what the previous ones leave, in the order they are applied.
    darkest, dark, lightest = darkest**power, dark**power, lightest**power
    shadows = _proposed(_shadows(dark))
    contrast = _proposed(_contrast(darkest, lightest))
    saturation = _proposed(_saturation(median(moment.color for moment in seen)))
    casts = [moment.cast for moment in seen if moment.cast]
    temperature = 0
    if len(casts) * 2 >= len(seen):
        u, v = (median(values) for values in zip(*casts, strict=True))
        temperature = _proposed(_temperature(u, v) * (1 + saturation / LIMIT))
    return ImageAdjustments(brightness, contrast, shadows, saturation, temperature)


def _brightness(middle: float) -> float:
    """What takes the middle to the nearest acceptable value: the closer it is, the less it changes."""
    target = min(max(middle, _MIDDLE_LOW), _MIDDLE_HIGH)
    if target == middle:
        return 0
    if middle <= 0 or middle >= 1:
        return LIMIT if middle <= 0 else -LIMIT
    power = math.log(target) / math.log(middle)
    return -math.log2(power) / BRIGHTNESS_STOPS * LIMIT


def _shadows(dark: float) -> float:
    """Only up."""
    if dark >= _DARK_QUARTER:
        return 0
    if dark <= 0:
        return LIMIT
    return (_DARK_QUARTER - dark) / (dark * (1 - dark) ** 3) / SHADOWS_UP * LIMIT


def _contrast(darkest: float, lightest: float) -> float:
    """Only up, and without losing what is darkest or lightest."""
    spread = lightest - darkest
    if spread >= _RANGE:
        return 0
    furthest = max(lightest - 0.5, 0.5 - darkest, 0.01)
    gain = min(_RANGE / max(spread, 0.01), 0.5 / furthest)
    return max(0, gain - 1) / CONTRAST_GAIN * LIMIT


def _saturation(color: float) -> float:
    """Only up, and nothing for a recording in black and white."""
    if not _NO_COLOR <= color < _POOR_COLOR:
        return 0
    return (_POOR_COLOR / color - 1) * LIMIT


def _temperature(u: float, v: float) -> float:
    """Against the part of the cast that the temperature can correct: from blue to orange."""
    cast = (u * TEMPERATURE_U + v * TEMPERATURE_V) / (TEMPERATURE_U**2 + TEMPERATURE_V**2)
    excess = max(0, abs(cast) - _ACCEPTED_CAST)
    return -math.copysign(excess, cast) * LIMIT


def _proposed(value: float) -> int:
    value = round(min(max(value, -MAX_PROPOSED), MAX_PROPOSED))
    return 0 if abs(value) < _MIN_PROPOSED else value


def _light(value: int) -> float:
    return min(max((value - _BLACK) / (_WHITE - _BLACK), 0), 1)


def _percentile[T](ordered: Sequence[T], percent: int) -> T:
    return ordered[min(len(ordered) - 1, len(ordered) * percent // 100)]
