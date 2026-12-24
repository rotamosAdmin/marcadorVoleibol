"""When each image of a still sponsor piece is seen, with its fades (S4 of `patrocinadores-en-el-video`).

Without drawing anything or FFmpeg: `sponsors` draws the images and writes the list.
"""

from collections.abc import Sequence

from .project_package import OverlayState

# Between nothing and an image, or between two images.
_FADE_STEPS = 4
# What is seen: so many steps of the way from the first image to the second. `None` is nothing.
Mix = tuple[str | None, str | None, int]
FULL = _FADE_STEPS + 1


def _mix(first: str | None, second: str | None, step: int) -> Mix:
    """The same one for a step and for its opposite on the way back, so that the image is reused."""
    if first is not None and (second is None or second < first):
        return (second, first, FULL - step)
    return (first, second, step)


def frames_changes(states: Sequence[OverlayState], fade_ms: int) -> list[tuple[int, Mix | None]]:
    """What is seen from each millisecond, with the fades. They start when the piece appears or changes, and
    end just when it disappears."""
    changes: dict[int, Mix | None] = {0: None}
    shown: str | None = None
    for index, state in enumerate(states):
        start, frame = state.from_ms, state.frame
        if frame is None:
            changes[start] = shown = None
            continue
        following = states[index + 1] if index + 1 < len(states) else None
        fades_in = frame != shown
        fades_out = following is not None and following.frame is None
        fade = fade_ms
        if following is not None:
            # If it is shown for too short a time, it fades faster.
            duration = following.from_ms - start
            fade = min(fade, duration // 2 if fades_in and fades_out else duration)
        if fade < _FADE_STEPS:
            fade = 0
        full: Mix = (None, frame, FULL)
        if fades_in and fade:
            for step in range(_FADE_STEPS):
                changes[start + fade * step // _FADE_STEPS] = _mix(shown, frame, step + 1)
            changes[start + fade] = full
        else:
            changes[start] = full
        if fades_out and fade:
            for step in range(_FADE_STEPS):
                at = following.from_ms - fade + fade * step // _FADE_STEPS
                changes[at] = _mix(frame, None, step + 1)
        shown = frame
    return list(changes.items())
