"""Each scenario of the `renderer-project-reader` spec that depends on both the package and the video."""

from dataclasses import replace
from fractions import Fraction
from pathlib import Path

import pytest

from conftest import FIXTURES
from volleyscore_renderer import preflight
from volleyscore_renderer.errors import RendererError
from volleyscore_renderer.ffmpeg_tools import find_ffmpeg
from volleyscore_renderer.preflight import check_inputs, format_time
from volleyscore_renderer.video_info import VideoInfo

MATCH = FIXTURES / "match.zip"
VIDEO = Path("video.mp4")


@pytest.fixture
def probe(monkeypatch):
    """Replaces the analysis of the video, of 60 s unless something else is said."""

    def use(**changes):
        info = VideoInfo(
            path=VIDEO, stream_index=0, duration_ms=60_000, exact_duration=True, width=1920, height=1080,
            rotation=0,
            frame_rate=Fraction(25), variable_frame_rate=False, color_matrix="bt709", hdr=False,
            deep_color=False, square_pixels=True, interlaced=False,
            audio_codecs=("aac",),
        )  # fmt: skip
        monkeypatch.setattr(preflight, "probe_video", lambda path, tools: replace(info, **changes))

    return use


def test_everything_right(make_video):
    result = check_inputs(MATCH, make_video("a.mp4", seconds=60))
    assert (result.errors, result.warnings) == ((), ())
    assert result.ready() == (result.package, result.video, result.tools)
    assert result.package and result.video and result.tools


def test_real_interlaced_video(make_video):
    video = make_video("a.mp4", "-vf", "setfield=tff", "-flags", "+ildct+ilme", seconds=60)
    result = check_inputs(MATCH, video)
    assert result.errors == ()
    (warning,) = result.warnings
    assert "entrelazado" in warning
    # The warnings do not prevent it: the user accepts them.
    assert result.ready()


def test_real_video_shorter_than_the_match(make_video):
    result = check_inputs(MATCH, make_video("a.mp4", seconds=49))
    assert result.errors == ()
    assert result.warnings == (
        "1 cambio del marcador es posterior al final del vídeo (00:49.000) y no se verá: 00:50.000.",
    )
    # The warnings do not prevent it: the user accepts them.
    assert result.ready()


def test_several_changes_after_the_end(probe):
    probe(duration_ms=45_000)  # A change at the very end is not seen either.
    (warning,) = check_inputs(MATCH, VIDEO).warnings
    assert warning.startswith("3 cambios del marcador son posteriores al final del vídeo")
    assert warning.endswith("no se verán: 00:45.000, 00:48.000, 00:50.000.")


def test_many_changes_after_the_end(probe, make_package):
    probe(duration_ms=1500)
    states = [{"fromMs": ms * 1000, "frame": "overlay/frames/0001.svg"} for ms in range(1, 20)]
    (warning,) = check_inputs(make_package(timeline={"states": states}), VIDEO).warnings
    assert warning.endswith("00:11.000 y 8 más.")


def test_all_the_changes_after_the_end(probe):
    probe(duration_ms=2000)
    result = check_inputs(MATCH, VIDEO)
    assert len(result.errors) == 1
    assert "Todos los cambios" in result.errors[0]
    with pytest.raises(RendererError):
        result.ready()


def frame(number):
    return f"overlay/frames/{number:04}.svg"


def test_all_the_changes_after_the_end_with_the_scoreboard_visible_from_the_start(probe, make_package):
    probe(duration_ms=2000)
    states = [{"fromMs": 0, "frame": frame(1)}, {"fromMs": 5000, "frame": frame(2)}]
    assert "Todos los cambios" in check_inputs(make_package(timeline={"states": states}), VIDEO).errors[0]


def test_scoreboard_without_changes(probe, make_package):
    probe()
    path = make_package(timeline={"states": [{"fromMs": 0, "frame": frame(1)}]})
    result = check_inputs(path, VIDEO)
    assert result.warnings == () and result.ready()


@pytest.mark.parametrize("change, expected", [
    ({"variable_frame_rate": True}, "frecuencia de fotogramas variable"),
    ({"hdr": True, "deep_color": True}, "HDR"),
    ({"deep_color": True}, "más de 8 bits"),
    ({"square_pixels": False}, "píxeles no cuadrados"),
    ({"interlaced": True}, "entrelazado"),
])  # fmt: skip
def test_delicate_features(probe, change, expected):
    probe(**change)
    result = check_inputs(MATCH, VIDEO)
    (warning,) = result.warnings
    assert expected in warning
    # The warnings do not prevent it: the user accepts them.
    assert result.ready()


def test_without_ffmpeg(tmp_path):
    result = check_inputs(MATCH, VIDEO, lambda: find_ffmpeg(tmp_path, ""))
    (error,) = result.errors
    assert "No se encuentra FFmpeg" in error
    assert result.package
    with pytest.raises(RendererError):
        result.ready()


def test_all_the_errors_at_once(tmp_path):
    result = check_inputs(FIXTURES / "incomplete.zip", tmp_path / "missing.mp4")
    assert len(result.errors) == 2
    with pytest.raises(RendererError):
        result.ready()


def test_format_time():
    assert format_time(0) == "00:00.000"
    assert format_time(4_710_250) == "1:18:30.250"


def test_one_file_not_chosen_yet(make_package, make_video):
    package = check_inputs(make_package(), None)
    assert package.package and not package.video and not package.errors
    video = check_inputs(None, make_video("a.mp4"))
    assert video.video and not video.package and not video.errors
    # Without one of them there is nothing to generate, though nothing is wrong.
    for result in (package, video):
        with pytest.raises(ValueError):
            result.ready()


def test_the_first_error_is_raised(tmp_path):
    with pytest.raises(RendererError) as raised:
        check_inputs(FIXTURES / "incomplete.zip", tmp_path / "missing.mp4").ready()
    assert str(raised.value) == check_inputs(FIXTURES / "incomplete.zip", tmp_path / "missing.mp4").errors[0]
