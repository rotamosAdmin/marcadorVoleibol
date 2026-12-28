"""Light and color of the recording: what the user chooses and what it does to each value (D1 and D2 of
`ajustes-de-imagen`).

One table per channel, in 8 bits and limited range. FFmpeg calculates it from `lut_filter`; `adjust`, the same
formula, is the reference that `fixtures/image-adjustments.json` shares with the web.
"""

import math
from dataclasses import asdict, dataclass, fields

LIMIT = 100
# How far each one goes at its limit.
_BRIGHTNESS_STOPS = 0.8
_SHADOWS_UP, _SHADOWS_DOWN = 2.0, 0.9
_CONTRAST = 0.5
_TEMPERATURE_U, _TEMPERATURE_V = -12, 8
# Limited range.
_BLACK, _WHITE = 16, 235
_COLOR_MIN, _COLOR_MAX, _GRAY = 16, 240, 128


@dataclass(frozen=True)
class ImageAdjustments:
    """Whole numbers from -100 to 100; 0 leaves it as it is. Raises `ValueError` if one is not valid."""

    brightness: int = 0
    contrast: int = 0
    shadows: int = 0
    saturation: int = 0
    temperature: int = 0

    def __post_init__(self):
        for name, value in asdict(self).items():
            if isinstance(value, bool) or not isinstance(value, int) or not -LIMIT <= value <= LIMIT:
                raise ValueError(f"Invalid {name}")

    def __bool__(self) -> bool:
        """Whether they change anything."""
        return self.changes_light or self.changes_color

    @property
    def changes_light(self) -> bool:
        return bool(self.brightness or self.contrast or self.shadows)

    @property
    def changes_color(self) -> bool:
        return bool(self.saturation or self.temperature)

    def details(self) -> dict[str, int]:
        return asdict(self)


NO_ADJUSTMENTS = ImageAdjustments()


def parse_adjustments(value: object) -> ImageAdjustments:
    """From the interface or a saved queue: `None`, or an object where what is missing is 0. Raises
    `ValueError` if it is not valid."""
    if value is None:
        return NO_ADJUSTMENTS
    names = {field.name for field in fields(ImageAdjustments)}
    if not isinstance(value, dict) or not value.keys() <= names:
        raise ValueError("Invalid image adjustments")
    return ImageAdjustments(**value)


@dataclass(frozen=True)
class _Curve:
    """The numbers of the formula: the first three, of the light; the others, of the color."""

    power: float
    shadows: float
    contrast: float
    saturation: float
    shift_u: float
    shift_v: float


def _curve(adjustments: ImageAdjustments) -> _Curve:
    shadows, temperature = adjustments.shadows / LIMIT, adjustments.temperature / LIMIT
    return _Curve(
        power=2 ** -(_BRIGHTNESS_STOPS * adjustments.brightness / LIMIT),
        # With these limits the curve never goes down.
        shadows=shadows * (_SHADOWS_UP if shadows > 0 else _SHADOWS_DOWN),
        contrast=1 + _CONTRAST * adjustments.contrast / LIMIT,
        saturation=1 + adjustments.saturation / LIMIT,
        shift_u=_TEMPERATURE_U * temperature,
        shift_v=_TEMPERATURE_V * temperature,
    )


def adjust(adjustments: ImageAdjustments, y: int, u: int, v: int) -> tuple[int, int, int]:
    """What becomes of a value of each channel, from 0 to 255."""
    curve = _curve(adjustments)
    if adjustments.changes_light:
        light = (_clip(y, _BLACK, _WHITE) - _BLACK) / (_WHITE - _BLACK)
        light = light**curve.power
        light += curve.shadows * light * (1 - light) ** 3
        light = _clip(0.5 + (light - 0.5) * curve.contrast, 0, 1)
        y = _round(_BLACK + (_WHITE - _BLACK) * light)
    if adjustments.changes_color:
        u, v = (
            _round(_clip(_GRAY + (value - _GRAY) * curve.saturation + shift, _COLOR_MIN, _COLOR_MAX))
            for value, shift in ((u, curve.shift_u), (v, curve.shift_v))
        )
    return y, u, v


def lut_filter(adjustments: ImageAdjustments) -> str:
    """The same as `adjust`, for FFmpeg, that calculates each table once. It takes 8 bits, limited range."""
    curve = _curve(adjustments)
    # Not the default, which clips to the limited range: what is not adjusted stays as it is.
    y = u = v = "val"
    if adjustments.changes_light:
        span = _WHITE - _BLACK
        y = (
            f"st(0,pow((clip(val,{_BLACK},{_WHITE})-{_BLACK})/{span},{curve.power:.17f}));"
            f"st(0,ld(0)+({curve.shadows:.17f})*ld(0)*pow(1-ld(0),3));"
            f"floor({_BLACK}+{span}*clip(0.5+(ld(0)-0.5)*{curve.contrast:.17f},0,1)+0.5)"
        )
    if adjustments.changes_color:
        u, v = (
            f"floor(clip({_GRAY}+(val-{_GRAY})*{curve.saturation:.17f}+({shift:.17f}),"
            f"{_COLOR_MIN},{_COLOR_MAX})+0.5)"
            for shift in (curve.shift_u, curve.shift_v)
        )
    return f"lutyuv=y='{y}':u='{u}':v='{v}'"


def _clip(value: float, low: float, high: float) -> float:
    return min(max(value, low), high)


def _round(value: float) -> int:
    """Halves up, as in FFmpeg and JavaScript; `round` would take them to the even number."""
    return math.floor(value + 0.5)
