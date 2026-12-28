"""The picture of the recording that the interface asks for (`image-adjustments`, "Imagen del partido con los
ajustes")."""

import base64
import io
import subprocess

import pytest
from PIL import Image

from volleyscore_renderer.bridge import Bridge
from volleyscore_renderer.errors import RendererError
from volleyscore_renderer.video_frame import read_frame
from volleyscore_renderer.video_info import probe_video

LEFT, RIGHT = (0x30, 0x60, 0xA0), (0xC0, 0x80, 0x40)
OUTSIDE = "Ese momento está fuera del vídeo."
UNREADABLE = "No se puede leer la imagen de ese momento."


@pytest.fixture
def api():
    return Bridge(None, None, None, None)


@pytest.fixture
def make_halves(tools, tmp_path):
    """Its left half of a color and the other one of another, that are swapped after the first second."""

    def make(name="a.mp4", *options, size=(320, 180), matrix="bt709", pixels="yuv420p", seconds=2):
        width, height = size
        paths = []
        for number, colors in enumerate(((LEFT, RIGHT), (RIGHT, LEFT))):
            image = Image.new("RGB", size, colors[0])
            image.paste(colors[1], (width // 2, 0, width, height))
            paths.append(tmp_path / f"half-{number}.png")
            image.save(paths[-1])
        path = tmp_path / name
        stills = [arg for still in paths for arg in ("-loop", "1", "-framerate", "25", "-i", still)]
        subprocess.run(
            [tools.ffmpeg, "-v", "error", "-y", *stills, "-filter_complex",
             f"[0][1]overlay=enable='gte(t,1)':format=gbrp,scale=out_color_matrix={matrix}:out_range=tv,"
             f"format={pixels},setparams=colorspace={matrix}", "-t", str(seconds),
             "-c:v", "libx264", "-qp", "0", *options, path],
            check=True, stdin=subprocess.DEVNULL, timeout=60,
        )  # fmt: skip
        return path

    return make


def seen(answer):
    assert answer["errors"] == []
    data = base64.b64decode(answer["frame"]["image"], validate=True)
    return Image.open(io.BytesIO(data)).convert("RGB")


def halves(image):
    width, height = image.size
    return [image.getpixel((x, height // 2)) for x in (width // 4, width * 3 // 4)]


def like(*colors):
    return [pytest.approx(color, abs=5) for color in colors]


def test_the_moment(api, make_halves):
    video = str(make_halves())
    first, later = (seen(api.video_frame(video, ms)) for ms in (0, 1500))
    assert first.size == (320, 180)
    assert halves(first) == like(LEFT, RIGHT) and halves(later) == like(RIGHT, LEFT)


@pytest.mark.parametrize("ms", [1960, 1970, 1999])
def test_the_last_moment(api, make_halves, ms):
    """After the instant of the last frame, that one is still seen."""
    assert halves(seen(api.video_frame(str(make_halves()), ms))) == like(RIGHT, LEFT)


@pytest.mark.parametrize("matrix, tagged, size, expected", [
    ("bt709", True, (320, 180), "bt709"),
    ("smpte170m", True, (1280, 720), "bt601"),
    ("bt2020nc", True, (320, 180), "bt2020"),
    # As in the video that is generated: HD that does not say it is bt709, and the others, bt601.
    ("bt709", False, (1280, 720), "bt709"),
    ("smpte170m", False, (320, 180), "bt601"),
])  # fmt: skip
def test_colors(api, make_halves, tools, tmp_path, matrix, tagged, size, expected):
    path = make_halves(size=size, matrix=matrix)
    if not tagged:
        plain = tmp_path / "plain.mp4"
        subprocess.run(
            [tools.ffmpeg, "-v", "error", "-i", path, "-vf", "setparams=colorspace=unknown",
             "-c:v", "libx264", "-qp", "0", plain],
            check=True, stdin=subprocess.DEVNULL, timeout=60,
        )  # fmt: skip
        path = plain
    assert (probe_video(path, tools).color_matrix is None) == (not tagged)
    answer = api.video_frame(str(path), 0)
    assert answer["frame"]["matrix"] == expected
    assert halves(seen(answer)) == like(LEFT, RIGHT)


def test_10_bits(api, make_halves):
    path = make_halves("a.mkv", pixels="yuv420p10le")
    assert halves(seen(api.video_frame(str(path), 0))) == like(LEFT, RIGHT)


@pytest.mark.parametrize("size, expected", [
    ((1920, 1080), (1280, 720)), ((1080, 1920), (720, 1280)), ((1280, 720), (1280, 720)),
    ((640, 360), (640, 360)),
])  # fmt: skip
def test_720_at_most(api, make_halves, size, expected):
    assert seen(api.video_frame(str(make_halves(size=size)), 0)).size == expected


def test_turned(api, make_halves, tools, tmp_path):
    turned = tmp_path / "turned.mp4"
    subprocess.run(
        [tools.ffmpeg, "-v", "error", "-display_rotation", "90", "-i", make_halves(size=(1920, 1080)),
         "-c", "copy", turned],
        check=True, stdin=subprocess.DEVNULL, timeout=60,
    )  # fmt: skip
    assert probe_video(turned, tools).rotation == 90
    image = seen(api.video_frame(str(turned), 0))
    assert image.size == (720, 1280)
    # 90 degrees counterclockwise: the left half is now the bottom one.
    assert [image.getpixel((360, y)) for y in (320, 960)] == like(RIGHT, LEFT)


def test_pixels_that_are_not_square(api, make_video):
    path = make_video("a.mp4", "-vf", "setsar=4/3", size="1440x1080")
    assert seen(api.video_frame(str(path), 0)).size == (1280, 720)


@pytest.mark.parametrize("ms", [2000, 750_000])
def test_outside_the_video(api, make_halves, ms):
    assert api.video_frame(str(make_halves()), ms) == {"errors": [OUTSIDE], "frame": None}


def test_missing_file(api, tmp_path):
    answer = api.video_frame(str(tmp_path / "a.mp4"), 0)
    assert answer["frame"] is None and "No se encuentra" in answer["errors"][0]


def test_file_that_is_not_a_video(api, tmp_path):
    path = tmp_path / "a.mp4"
    path.write_bytes(b"nothing")
    answer = api.video_frame(str(path), 0)
    assert answer["frame"] is None and len(answer["errors"]) == 1


def test_damaged_after_it_was_read(make_halves, tools):
    path = make_halves()
    video = probe_video(path, tools)
    path.write_bytes(b"nothing")
    with pytest.raises(RendererError, match=UNREADABLE):
        read_frame(video, 0, tools)


def test_nothing_is_left(api, make_halves, system_temporary):
    api.video_frame(str(make_halves()), 0)
    assert list(system_temporary.iterdir()) == []


@pytest.mark.parametrize("ms", [-1, 1.5, True, "3", None])
def test_invalid_moment(api, tmp_path, ms):
    with pytest.raises(ValueError):
        api.video_frame(str(tmp_path / "a.mp4"), ms)


def test_invalid_path(api):
    with pytest.raises(ValueError):
        api.video_frame("a.mp4", 0)
